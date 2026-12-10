import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const MARKER = '<!-- ai-review -->'
export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const
export type Severity = (typeof SEVERITIES)[number]

export type Finding = {
  severity: Severity
  category: string
  file: string
  line?: number
  title: string
  detail: string
}

export type Review = { summary: string; findings: Finding[] }

const SERIOUS: readonly Severity[] = ['critical', 'high']

function field(source: object, key: string): unknown {
  return Object.entries(source).find(([name]) => name === key)?.[1]
}

function isFinding(value: unknown): value is Finding {
  if (typeof value !== 'object' || value === null) return false
  const severity = field(value, 'severity')
  return (
    SEVERITIES.some((s) => s === severity) &&
    typeof field(value, 'title') === 'string' &&
    typeof field(value, 'detail') === 'string'
  )
}

export function parseReview(raw: string | undefined): Review | undefined {
  if (!raw) return undefined
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (typeof data !== 'object' || data === null) return undefined
  const summary = field(data, 'summary')
  const findings = field(data, 'findings')
  if (typeof summary !== 'string' || !Array.isArray(findings)) return undefined
  return findings.every(isFinding) ? { summary, findings } : undefined
}

export function seriousFindings(review: Review): Finding[] {
  return review.findings.filter((f) => SERIOUS.includes(f.severity))
}

function plain(text: string): string {
  return text.replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;')).replace(/@/g, '@​')
}

const STORED = /<!-- ai-review-data:([0-9a-f]{40}):([A-Za-z0-9+/=]+) -->/
const SHA = /^[0-9a-f]{40}$/

export function encodeStored(review: Review, headSha: string): string {
  return `<!-- ai-review-data:${headSha}:${Buffer.from(JSON.stringify(review)).toString('base64')} -->`
}

export function readStored(body: string, headSha: string): string | undefined {
  const match = STORED.exec(body)
  if (match?.[1] !== headSha || !body.startsWith(MARKER)) return undefined
  const raw = Buffer.from(match[2] ?? '', 'base64').toString('utf8')
  return parseReview(raw) ? raw : undefined
}

export function applyOwnerMerge(review: Review): { review: Review; notes: string[] } {
  const isProtected = (f: Finding) =>
    f.category === 'protected-path' && SERIOUS.includes(f.severity)
  const files = [
    ...new Set(review.findings.filter(isProtected).map((f) => f.file.replace(/`/g, ''))),
  ]
  return {
    review: { ...review, findings: review.findings.filter((f) => !isProtected(f)) },
    notes: files.map((file) => `Owner merges: \`${file}\``),
  }
}

export function renderComment(
  review: Review | undefined,
  notes: readonly string[] = [],
  stored = '',
): string {
  if (!review) {
    return `${MARKER}\n## AI review\n\nThe review gave no usable result, so the check fails. Run the job again.\n`
  }
  const serious = seriousFindings(review).length
  const verdict =
    serious > 0
      ? `${serious} serious finding(s): the check fails.`
      : 'No serious finding: the check passes.'
  const rows = [...review.findings]
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
    .map((f) => {
      const where = f.file
        ? `\`${f.file.replace(/`/g, '')}${f.line ? `:${String(f.line)}` : ''}\``
        : ''
      return `- **${f.severity}** (${plain(f.category)}) ${where} ${plain(f.title)}\n  ${plain(f.detail)}`
    })
  const noteLines = notes.flatMap((note) => [`Note: ${plain(note)}`, ''])
  return [
    MARKER,
    '## AI review',
    '',
    verdict,
    '',
    plain(review.summary),
    '',
    ...noteLines,
    ...rows,
    ...(stored ? [stored] : []),
    '',
  ].join('\n')
}

export function exitCode(review: Review | undefined): number {
  return review && seriousFindings(review).length === 0 ? 0 : 1
}

function printStored(): void {
  const [, , , file, headSha] = process.argv
  if (!file || !headSha) throw new Error('usage: node report.ts stored <comment file> <head sha>')
  const stored = readStored(readFileSync(file, 'utf8'), headSha)
  if (stored) process.stdout.write(stored)
}

function judge(parsed: Review | undefined) {
  const applied =
    parsed && process.env['OWNER_MERGE'] === 'true' ? applyOwnerMerge(parsed) : undefined
  const headSha = process.env['HEAD_SHA'] ?? ''
  return {
    review: applied ? applied.review : parsed,
    notes: applied?.notes ?? [],
    stored: parsed && SHA.test(headSha) ? encodeStored(parsed, headSha) : '',
  }
}

function main(): void {
  if (process.argv[2] === 'stored') {
    printStored()
    return
  }
  const file = process.argv[2]
  if (!file) throw new Error('usage: node report.ts <comment file>')
  const { review, notes, stored } = judge(parseReview(process.env['REVIEW_JSON']))
  writeFileSync(file, renderComment(review, notes, stored))
  const code = exitCode(review)
  if (code !== 0)
    console.error(
      '::error title=AI review::No usable review or a serious finding. Read the comment.',
    )
  process.exit(code)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()

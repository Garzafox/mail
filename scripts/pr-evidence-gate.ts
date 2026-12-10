import { readFileSync } from 'node:fs'

const UI_PATHS = [/^src\/.+\.(tsx|css)$/, /^public\/.+\.(png|svg|jpe?g|webp|ico)$/]
const GENERATED = [/^convex\/_generated\//]

export const UI_WAIVER = 'no-visual-change'
export const FLOW_WAIVER = 'no-flow-change'

export function isUiPath(path: string): boolean {
  return UI_PATHS.some((pattern) => pattern.test(path))
}

export function isBackendPath(path: string): boolean {
  return (
    /^convex\/.+\.ts$/.test(path) &&
    !path.endsWith('.test.ts') &&
    !GENERATED.some((pattern) => pattern.test(path))
  )
}

function withoutComments(body: string): string {
  return body.replace(/<!--[\s\S]*?-->/g, '')
}

function renderedText(body: string): string {
  return withoutComments(body)
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
    .replace(/`[^`\n]*`/g, '')
}

const IMAGES = [
  /!\[[^\]]*\]\(\s*<?https?:\/\/[^)\s]+/,
  /<img\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i,
  /https:\/\/github\.com\/user-attachments\/assets\/[\w-]+/,
]

export function showsImage(body: string): boolean {
  const text = renderedText(body)
  return IMAGES.some((pattern) => pattern.test(text))
}

export function showsDiagram(body: string): boolean {
  return /^(`{3,}|~{3,})[ \t]*mermaid[ \t]*\n(?!\1)\s*\S/m.test(withoutComments(body))
}

export function waiverReason(body: string, key: string): string | null {
  for (const match of renderedText(body).matchAll(/^([\w-]+):[ \t]*(\S.*)$/gm)) {
    if (match[1]?.toLowerCase() === key) return match[2]?.trim() ?? null
  }
  return null
}

export type PullRequest = { author: string; files: string[]; body: string }
export type Verdict = { pass: boolean; message: string }

type Rule = {
  kind: string
  applies: (path: string) => boolean
  shown: (body: string) => boolean
  waiver: string
  fix: string
}

const RULES: Rule[] = [
  {
    kind: 'UI',
    applies: isUiPath,
    shown: showsImage,
    waiver: UI_WAIVER,
    fix: `Add a screenshot to the Evidence section, or add the line "${UI_WAIVER}: <reason>".`,
  },
  {
    kind: 'backend',
    applies: isBackendPath,
    shown: (body) => showsDiagram(body) || showsImage(body),
    waiver: FLOW_WAIVER,
    fix: `Add a Mermaid diagram of the flow, or add the line "${FLOW_WAIVER}: <reason>".`,
  },
]

function judge(rule: Rule, pr: PullRequest): Verdict | null {
  const files = pr.files.filter(rule.applies)
  if (files.length === 0) return null
  if (rule.shown(pr.body)) return { pass: true, message: `${rule.kind}: evidence found.` }
  const reason = waiverReason(pr.body, rule.waiver)
  if (reason) return { pass: true, message: `${rule.kind}: waived. ${reason}` }
  return {
    pass: false,
    message: `${rule.kind}: ${files.length} changed file(s) and no evidence. ${rule.fix}`,
  }
}

export function evidenceGate(pr: PullRequest): Verdict {
  if (pr.author.endsWith('[bot]')) return { pass: true, message: 'A bot opened this pull request.' }
  const verdicts = RULES.map((rule) => judge(rule, pr)).filter((v) => v !== null)
  if (verdicts.length === 0)
    return { pass: true, message: 'No UI file and no backend file changed.' }
  return { pass: verdicts.every((v) => v.pass), message: verdicts.map((v) => v.message).join('\n') }
}

export function parsePullRequestApi(raw: unknown): {
  body: string | null
  user: { login: string }
} {
  if (typeof raw !== 'object' || raw === null) throw new Error('Unexpected API answer')
  const body = 'body' in raw && typeof raw.body === 'string' ? raw.body : null
  const user = 'user' in raw && typeof raw.user === 'object' && raw.user !== null ? raw.user : {}
  const login = 'login' in user && typeof user.login === 'string' ? user.login : 'unknown'
  return { body, user: { login } }
}

export function fromBodyFile(args: string[]): PullRequest {
  const [first = '', second, ...rest] = args
  if (first === '--body' && second)
    return { author: 'local', body: readFileSync(second, 'utf8'), files: rest }
  throw new Error('Usage: node scripts/pr-evidence-cli.ts <PR number> | --body <file> <path>...')
}

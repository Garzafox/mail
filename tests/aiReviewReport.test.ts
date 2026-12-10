import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  MARKER,
  applyOwnerMerge,
  encodeStored,
  readStored,
  exitCode,
  parseReview,
  renderComment,
  seriousFindings,
} from '../.github/actions/ai-review-report/report.ts'

const finding = (severity: string) => ({
  severity,
  category: 'bug',
  file: 'a.ts',
  line: 3,
  title: 'T <b>',
  detail: 'ping @owner',
})

const raw = (findings: unknown[]) => JSON.stringify({ summary: 'S', findings })

describe('parseReview', () => {
  it('rejects missing, broken and malformed input', () => {
    expect(parseReview(undefined)).toBeUndefined()
    expect(parseReview('{')).toBeUndefined()
    expect(parseReview('3')).toBeUndefined()
    expect(parseReview('{"summary":1,"findings":[]}')).toBeUndefined()
    expect(parseReview(raw([{ severity: 'bad', title: 'x', detail: 'y' }]))).toBeUndefined()
    expect(parseReview(raw([null]))).toBeUndefined()
  })

  it('accepts a valid review', () => {
    expect(parseReview(raw([finding('low')]))?.findings).toHaveLength(1)
  })
})

describe('verdict', () => {
  it('fails on critical and high only', () => {
    expect(exitCode(parseReview(raw([finding('medium'), finding('low')])))).toBe(0)
    expect(exitCode(parseReview(raw([finding('high')])))).toBe(1)
    expect(exitCode(parseReview(raw([finding('critical')])))).toBe(1)
    expect(exitCode(undefined)).toBe(1)
    expect(exitCode(parseReview(raw([])))).toBe(0)
  })

  it('lists serious findings', () => {
    const review = parseReview(raw([finding('high'), finding('low')]))
    expect(review && seriousFindings(review)).toHaveLength(1)
  })
})

describe('renderComment', () => {
  it('escapes markup and mentions, and sorts by severity', () => {
    const review = parseReview(raw([finding('low'), finding('critical')]))
    const text = renderComment(review)
    expect(text.startsWith(MARKER)).toBe(true)
    expect(text).toContain('1 serious finding(s)')
    expect(text).toContain('&lt;b&gt;')
    expect(text).not.toContain('@owner')
    expect(text.indexOf('critical')).toBeLessThan(text.indexOf('**low**'))
  })

  it('says so when there is no usable result and when the diff is clean', () => {
    expect(renderComment(undefined)).toContain('no usable result')
    expect(renderComment(parseReview(raw([])))).toContain('No serious finding')
  })

  it('handles a finding with no file or line', () => {
    const review = parseReview(
      raw([{ severity: 'low', category: 'x', file: '', title: 't', detail: 'd' }]),
    )
    expect(renderComment(review)).toContain('**low**')
  })
})

const script = resolve(__dirname, '../.github/actions/ai-review-report/report.ts')
const workflow = readFileSync(resolve(__dirname, '../.github/workflows/ai-review.yml'), 'utf8')

function run(review: string | undefined, extra: Record<string, string> = {}) {
  const file = join(mkdtempSync(join(tmpdir(), 'ai-review-')), 'comment.md')
  const env = {
    ...(review === undefined ? {} : { REVIEW_JSON: review }),
    ...extra,
  }
  let status = 0
  try {
    execFileSync(process.execPath, [script, file], { env, stdio: 'pipe' })
  } catch (error) {
    status = error instanceof Error && 'status' in error ? Number(error.status) : -1
  }
  return { status, comment: readFileSync(file, 'utf8') }
}

describe('the owner-merge label', () => {
  const protectedPath = {
    ...finding('high'),
    category: 'protected-path',
    file: '.github/workflows/ci.yml',
  }
  const label = { OWNER_MERGE: 'true' }

  it('passes when the label is present and only protected-path findings are serious', () => {
    const result = run(raw([protectedPath, finding('low')]), label)
    expect(result.status).toBe(0)
    expect(result.comment).toContain('Owner merges: `.github/workflows/ci.yml`')
  })

  it('fails when the label is present and another category is serious', () => {
    for (const category of ['bug', 'security', 'personal-data', 'guardrail', 'claude-md']) {
      expect(run(raw([protectedPath, { ...finding('critical'), category }]), label).status).toBe(1)
    }
  })

  it('fails when the label is absent and a protected-path finding is high', () => {
    expect(run(raw([protectedPath])).status).toBe(1)
    expect(run(raw([protectedPath]), { OWNER_MERGE: 'false' }).status).toBe(1)
  })

  it('does not pass a missing or a broken review, label or not', () => {
    expect(run(undefined, label).status).toBe(1)
    expect(run('{', label).status).toBe(1)
  })

  it('removes only serious protected-path findings', () => {
    const review = parseReview(
      raw([protectedPath, finding('high'), { ...protectedPath, severity: 'low' }]),
    )
    const applied = review && applyOwnerMerge(review)
    expect(applied?.review.findings.map((f) => `${f.category}:${f.severity}`)).toEqual([
      'bug:high',
      'protected-path:low',
    ])
  })
})

describe('the stored review', () => {
  const sha = 'a'.repeat(40)
  const review = parseReview(raw([finding('high')]))

  it('is read back for the same head commit only', () => {
    expect(review).toBeDefined()
    if (!review) return
    const body = renderComment(review, [], encodeStored(review, sha))
    expect(readStored(body, sha)).toBe(JSON.stringify(review))
    expect(readStored(body, 'b'.repeat(40))).toBeUndefined()
    expect(readStored(body.replace(MARKER, ''), sha)).toBeUndefined()
    expect(readStored(renderComment(review), sha)).toBeUndefined()
  })

  it('is written by the report when the head commit is known', () => {
    expect(readStored(run(raw([finding('low')]), { HEAD_SHA: sha }).comment, sha)).toBeDefined()
  })
})

describe('ai-review.yml', () => {
  it('runs again on a label change and reuses the stored review', () => {
    expect(workflow).toMatch(/types: \[[^\]]*\blabeled, unlabeled\]/)
    expect(workflow).toContain("steps.stored.outputs.json == ''")
    expect(workflow).toContain(
      'steps.stored.outputs.json || steps.claude.outputs.structured_output',
    )
    expect(workflow).toContain('.name == "owner-merge"')
    expect(workflow).toContain('.user.login == "github-actions[bot]"')
  })
})

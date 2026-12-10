import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ROOT } from './helpers.ts'

const root = ROOT
const doc = readFileSync(join(root, 'docs/bug-classes.md'), 'utf8')
const script = join(root, '.github/scripts/bug-class-review.sh')

const bugTemplate = readFileSync(join(root, '.github/ISSUE_TEMPLATE/bug.yml'), 'utf8')

const tableClasses = [...doc.matchAll(/^\| `([a-z-]+)`\s*\|/gm)].map((m) => m[1])
const dropdownOptions = (): string[] => {
  const block = /id: bug_class[\s\S]*?options:\n((?: {8}- .+\n)+)/.exec(bugTemplate)?.[1] ?? ''
  return [...block.matchAll(/- (.+)/g)].map((m) => m[1] ?? '')
}

describe('bug classes', () => {
  it('lists each class of the table in the Bug template, and no other named class', () => {
    const named = dropdownOptions().filter((o) => /^[a-z]+(-[a-z]+)*$/.test(o) && o !== 'other')
    expect(named.sort()).toEqual([...tableClasses].sort())
  })

  it('has the guard fields in the Bug template', () => {
    expect(bugTemplate).toContain('id: bug_class')
    expect(bugTemplate).toContain('id: guard')
  })
})

describe('bug-class-review.sh', () => {
  let tmp: string
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'bug-class-'))
  })
  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
  })

  const issues = [
    {
      number: 1,
      title: 'a',
      state: 'CLOSED',
      body: '### Bug class\n\nruntime-mismatch\n\n### Guard\n\nlint',
    },
    { number: 2, title: 'b', state: 'OPEN', body: '### Bug class\n\nruntime-mismatch' },
    { number: 3, title: 'c', state: 'CLOSED', body: '### Bug class\n\n_No response_' },
    { number: 4, title: 'd', state: 'CLOSED', body: 'no field' },
  ]

  const dryRun = (month: string) => {
    writeFileSync(join(tmp, 'gh'), `#!/bin/sh\ncat <<'J'\n${JSON.stringify(issues)}\nJ\n`)
    chmodSync(join(tmp, 'gh'), 0o755)
    return execFileSync('bash', [script], {
      encoding: 'utf8',
      env: {
        PATH: `${tmp}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`,
        DRY_RUN: 'true',
        MONTH: month,
        TMPDIR: tmp,
      },
    })
  }

  it('groups the bugs by the Bug class field and counts a missing field as unclassified', () => {
    const out = dryRun('2026-12')
    expect(out).toContain('# Bug class review 2026-12')
    expect(out).toContain('| `runtime-mismatch` | 2 | #1, #2 |')
    expect(out).toContain('| `unclassified` | 2 | #3, #4 |')
    expect(out).toContain('pie title')
  })

  it('refuses a month that is not YYYY-MM', () => {
    expect(() => dryRun('2026-13')).toThrow()
  })
})

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROOT } from './helpers.ts'

const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8')

const section = (title: string): string => {
  const start = claude.indexOf(`## ${title}`)
  const next = claude.indexOf('\n## ', start + 1)
  return claude.slice(start, next === -1 ? undefined : next)
}

describe('CLAUDE.md', () => {
  it('names only files that exist in "Where rules live"', () => {
    const files = [...section('Where rules live').matchAll(/^\|[^|]*\|\s*`([^`]+)`/gm)].map(
      (m) => m[1] ?? '',
    )
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it('names the hook file and the gate that exist', () => {
    for (const file of [
      '.claude/hooks/guard-main.py',
      'scripts/pr-evidence-gate.ts',
      'convex/lib/flags.ts',
      'e2e/a11y.spec.ts',
    ]) {
      expect(claude).toContain(file)
      expect(existsSync(join(ROOT, file)), file).toBe(true)
    }
  })

  it('keeps the skip-owner rule for the question label', () => {
    expect(section('Issues from skills that skip the owner')).toContain(
      'The grilling step was skipped.',
    )
  })
})

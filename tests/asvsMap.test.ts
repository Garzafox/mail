import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { countsOf, type Row, rowsOf, STATUSES } from '../scripts/asvs-counts.ts'
import { ROOT } from './helpers.ts'

const map = readFileSync(`${ROOT}docs/asvs.md`, 'utf8')
const parsed: unknown = JSON.parse(readFileSync(`${ROOT}tests/asvsIds.json`, 'utf8'))
const official = Array.isArray(parsed)
  ? parsed.filter((id): id is string => typeof id === 'string')
  : []

type Mode = 'template' | 'project'

function modeOf(markdown: string): Mode {
  return /^Fill mode: project$/m.test(markdown) ? 'project' : 'template'
}

function pathsOf(proof: string): string[] {
  return [...proof.matchAll(/`([^`]+)`/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]))
}

function proofProblemsOf(row: Row, fileExists: (path: string) => boolean): string[] {
  const paths = pathsOf(row.proof)
  if (paths.length === 0) return [`${row.id}: met without a test or file`]
  return paths
    .filter((path) => !fileExists(path))
    .map((path) => `${row.id}: ${path} does not exist`)
}

function statusProblemsOf(row: Row, fileExists: (path: string) => boolean): string[] {
  if (row.status === 'met') return proofProblemsOf(row, fileExists)
  if (row.status === 'gap' && !/#\d+/.test(row.proof))
    return [`${row.id}: gap without a follow-up issue`]
  return []
}

function problemsOf(row: Row, mode: Mode, fileExists: (path: string) => boolean): string[] {
  if (!STATUSES.includes(row.status)) return [`${row.id}: unknown status "${row.status}"`]
  if (row.status === 'to fill')
    return mode === 'project' ? [`${row.id}: to fill in project mode`] : []
  const problems: string[] = []
  if (!row.text) problems.push(`${row.id}: no requirement text`)
  if (!row.control || row.control === '-' || row.control === 'to fill') {
    problems.push(`${row.id}: ${row.status === 'not applicable' ? 'no reason' : 'no control'}`)
  }
  return [...problems, ...statusProblemsOf(row, fileExists)]
}

const inRepo = (path: string) => existsSync(`${ROOT}${path}`)
const rows = rowsOf(map)

describe('docs/asvs.md', () => {
  it('has one row for each ASVS 5.0.0 level 1 requirement', () => {
    const ids = rows.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual([...official].sort())
  })

  it('gives each row a control and proof, or a reason why it does not apply', () => {
    expect(rows.flatMap((row) => problemsOf(row, modeOf(map), inRepo))).toEqual([])
  })

  it('counts the rows of each status from the rows', () => {
    const counts = countsOf(rows)
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(rows.length)
    expect(Object.keys(counts)).toEqual(STATUSES)
  })

  it('does not hand-write the counts in the doc', () => {
    expect(map).not.toMatch(/^\| `(met|gap|not applicable|to fill)` +\| +\d+/m)
    expect(map).toContain('pnpm asvs:counts')
  })

  it('fails a canary row that has no control and no reason', () => {
    const canary = rowsOf(
      [
        '| V0.0.1 | Canary. | met |  | `tests/asvsMap.test.ts` |',
        '| V0.0.2 | Canary. | not applicable | - | - |',
        '| V0.0.3 | Canary. | gap | Nothing yet | - |',
        '| V0.0.4 | Canary. | met | A control | `no/such/file.ts` |',
        '| V0.0.5 | Canary. | maybe | A control | - |',
      ].join('\n'),
    )
    expect(canary.flatMap((row) => problemsOf(row, 'project', inRepo))).toEqual([
      'V0.0.1: no control',
      'V0.0.2: no reason',
      'V0.0.3: gap without a follow-up issue',
      'V0.0.4: no/such/file.ts does not exist',
      'V0.0.5: unknown status "maybe"',
    ])
  })

  it('accepts a to fill row in template mode and fails it in project mode', () => {
    const canary = rowsOf('| V0.0.6 | Canary. | to fill | to fill | - |')
    expect(canary.flatMap((row) => problemsOf(row, 'template', inRepo))).toEqual([])
    expect(canary.flatMap((row) => problemsOf(row, 'project', inRepo))).toEqual([
      'V0.0.6: to fill in project mode',
    ])
    expect(modeOf('Fill mode: project')).toBe('project')
    expect(modeOf('Fill mode: template')).toBe('template')
    expect(modeOf(map)).toBe('project')
  })
})

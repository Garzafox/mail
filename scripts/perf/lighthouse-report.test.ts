import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { read } from '../../tests/helpers.ts'
import { build, limitsFrom, parseManifest, passes, renderReport } from './lighthouse-report.ts'

const limits = { minScore: 0.8, maxLcpMs: 4500, maxCls: 0.02, maxBytes: 520000 }

function lhr(score: number, lcp: number, cls: number, bytes: number) {
  return {
    categories: { performance: { score } },
    audits: {
      'largest-contentful-paint': { numericValue: lcp },
      'cumulative-layout-shift': { numericValue: cls },
      'total-byte-weight': { numericValue: bytes },
    },
  }
}

function fixtureDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'lhci-'))
  mkdirSync(dir, { recursive: true })
  const runs = [
    { name: 'lhr-1.json', data: lhr(0.5, 9000, 0.3, 900000), representative: false },
    { name: 'lhr-2.json', data: lhr(0.7, 3753, 0.03, 485156), representative: true },
    { name: 'lhr-3.json', data: lhr(0.9, 1000, 0, 100000), representative: false },
  ]
  for (const run of runs) writeFileSync(join(dir, run.name), JSON.stringify(run.data))
  const manifest = runs.map((run) => ({
    url: 'http://localhost:3611/',
    isRepresentativeRun: run.representative,
    jsonPath: `/ci/${run.name}`,
  }))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
  return dir
}

describe('limitsFrom', () => {
  it('reads the limits that lighthouserc.json asserts, so the table cannot drift from them', () => {
    expect(limitsFrom(JSON.parse(read('scripts/perf/lighthouserc.json')))).toEqual(limits)
  })

  it('throws when an assertion is missing', () => {
    expect(() => limitsFrom({ ci: { assert: { assertions: {} } } })).toThrow()
  })

  it('throws when the config is not an object', () => {
    expect(() => limitsFrom(null)).toThrow()
  })
})

describe('parseManifest', () => {
  it('rejects a manifest that is not a list', () => {
    expect(() => parseManifest({})).toThrow()
  })

  it('rejects an entry without a url', () => {
    expect(() => parseManifest([{ jsonPath: 'a.json' }])).toThrow()
  })
})

describe('build', () => {
  const report = build(fixtureDir(), limits, {
    run: 'https://example.test/run/1',
    artifact: 'https://example.test/run/1#artifacts',
  })

  it('writes one table for the page and uses only the median run', () => {
    expect(report).toContain('#### `/`')
    expect(report).toContain('| LCP | 3753 ms | at most 4500 ms | pass |')
    expect(report).toContain('| Total bytes | 485156 | at most 520000 | pass |')
    expect(report).not.toContain('900000')
  })

  it('marks a limit that fails', () => {
    expect(report).toContain('| Performance score | 0.70 | at least 0.8 | **fail** |')
    expect(report).toContain('| CLS | 0.030 | at most 0.02 | **fail** |')
    expect(report).toContain('**At least one limit fails.**')
  })

  it('links the run and the artifact', () => {
    expect(report).toContain('[Workflow run](https://example.test/run/1)')
    expect(report).toContain(
      '[Artifact `lighthouse-reports`](https://example.test/run/1#artifacts)',
    )
  })

  it('returns null when no results exist', () => {
    expect(build(join(tmpdir(), 'lhci-missing'), limits, {})).toBeNull()
  })

  it('returns null when no run is representative', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lhci-'))
    writeFileSync(join(dir, 'manifest.json'), '[]')
    expect(build(dir, limits, {})).toBeNull()
  })
})

describe('passes', () => {
  it('accepts values at the limit', () => {
    const run = { url: 'http://x/', score: 0.8, lcpMs: 4500, cls: 0.02, bytes: 520000 }
    expect(passes(run, limits)).toBe(true)
    expect(renderReport([run], limits, {})).toContain('All limits pass.')
  })

  it('names a page with an invalid url by its raw text', () => {
    const run = { url: 'not a url', score: 1, lcpMs: 1, cls: 0, bytes: 1 }
    expect(renderReport([run], limits, {})).toContain('#### `not a url`')
  })
})

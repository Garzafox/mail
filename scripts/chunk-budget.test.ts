import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUDGET, check, limitFor, readChunks } from './chunk-budget.ts'

describe('chunk budget', () => {
  it('gives the entry, route and CSS chunks their own limits', () => {
    expect(limitFor('index-abc.js')).toBe(BUDGET.entryGzipBytes)
    expect(limitFor('spike-abc.js')).toBe(BUDGET.routeGzipBytes)
    expect(limitFor('spike-abc.css')).toBe(BUDGET.cssGzipBytes)
  })

  it('passes chunks at or under the limit', () => {
    const result = check([{ name: 'spike-a.js', gzipBytes: BUDGET.routeGzipBytes }])
    expect(result.ok).toBe(true)
    expect(result.lines[0]).toContain('ok')
  })

  it('fails a chunk over the limit and names it', () => {
    const result = check([{ name: 'spike-a.js', gzipBytes: BUDGET.routeGzipBytes + 1 }])
    expect(result.ok).toBe(false)
    expect(result.lines[0]).toContain('OVER spike-a.js')
  })

  it('reads the gzip size of each js and css file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chunks-'))
    writeFileSync(join(dir, 'a.js'), 'x'.repeat(5000))
    writeFileSync(join(dir, 'b.css'), 'y'.repeat(5000))
    writeFileSync(join(dir, 'c.png'), 'z')
    const chunks = readChunks(dir)
    expect(chunks.map((chunk) => chunk.name).sort()).toEqual(['a.js', 'b.css'])
    for (const chunk of chunks) expect(chunk.gzipBytes).toBeLessThan(200)
  })
})

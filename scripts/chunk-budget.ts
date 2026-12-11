import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

export const BUDGET = {
  entryGzipBytes: 160_000,
  routeGzipBytes: 50_000,
  cssGzipBytes: 10_000,
} as const

export type Chunk = { name: string; gzipBytes: number }

export type BudgetResult = { ok: boolean; lines: string[] }

export function isEntry(name: string): boolean {
  return name.startsWith('index-')
}

export function limitFor(name: string): number {
  if (name.endsWith('.css')) return BUDGET.cssGzipBytes
  return isEntry(name) ? BUDGET.entryGzipBytes : BUDGET.routeGzipBytes
}

export function check(chunks: readonly Chunk[]): BudgetResult {
  const lines = chunks.map((chunk) => {
    const limit = limitFor(chunk.name)
    const state = chunk.gzipBytes <= limit ? 'ok  ' : 'OVER'
    return `${state} ${chunk.name} ${String(chunk.gzipBytes)} of ${String(limit)} gzip bytes`
  })
  return { ok: chunks.every((chunk) => chunk.gzipBytes <= limitFor(chunk.name)), lines }
}

export function readChunks(dir: string): Chunk[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
    .map((name) => ({ name, gzipBytes: gzipSync(readFileSync(join(dir, name))).length }))
}

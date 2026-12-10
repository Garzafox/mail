import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')

export function glossaryRows(text: string) {
  return text
    .split('\n')
    .filter(
      (line) => line.startsWith('| ') && !line.startsWith('| Term') && !line.startsWith('| ---'),
    )
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .map(([, term = '', meaning = '', avoid = '']) => ({ term, meaning, avoid }))
}

export function schemaTables(text: string): string[] {
  return [...text.matchAll(/^\s*(\w+):\s*defineTable\(/gm)].map((m) => m[1] ?? '')
}

export function tablesWithoutTerm(tables: readonly string[], terms: readonly string[]): string[] {
  const names = new Set(terms.map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, '')))
  return tables.filter((table) => {
    const key = table.toLowerCase()
    return !names.has(key) && !names.has(key.replace(/s$/, ''))
  })
}

const rows = glossaryRows(readFileSync(resolve(root, 'GLOSSARY.md'), 'utf8'))
const tables = schemaTables(readFileSync(resolve(root, 'convex/schema.ts'), 'utf8'))

describe('GLOSSARY.md', () => {
  it('has terms', () => {
    expect(rows.length).toBeGreaterThan(0)
  })

  it('names each term once', () => {
    const seen = rows.map((r) => r.term.toLowerCase())
    const duplicates = seen.filter((t, i) => seen.indexOf(t) !== i)
    expect(duplicates).toEqual([])
  })

  it('gives each term a meaning and an Avoid column', () => {
    expect(rows.filter((r) => !r.meaning || !r.avoid)).toEqual([])
  })

  it('reads the tables of the schema', () => {
    expect(tables).toContain('greetings')
  })

  it('has a term for each schema table', () => {
    expect(
      tablesWithoutTerm(
        tables,
        rows.map((r) => r.term),
      ),
    ).toEqual([])
  })
})

describe('tablesWithoutTerm', () => {
  it('matches a table to its singular term', () => {
    expect(tablesWithoutTerm(['greetings'], ['Greeting'])).toEqual([])
  })

  it('matches a table to a multi-word term', () => {
    expect(tablesWithoutTerm(['wideEvents'], ['Wide event'])).toEqual([])
  })

  it('reports a table with no term', () => {
    expect(tablesWithoutTerm(['invoices', 'greetings'], ['Greeting'])).toEqual(['invoices'])
  })
})

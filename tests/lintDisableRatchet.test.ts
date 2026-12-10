import { describe, expect, it } from 'vitest'
import { read, repoFiles } from './helpers.ts'

const DIRECTIVE = /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|istanbul ignore/g
const BASELINE: Readonly<Record<string, number>> = {}

export function countDirectives(text: string): number {
  return text.match(DIRECTIVE)?.length ?? 0
}

const CODE = /\.(ts|tsx|js|mjs)$/
const SELF = new Set(['tests/lintDisableRatchet.test.ts', 'eslint-rules/no-comments.ts'])
const SKIP = (file: string) =>
  SELF.has(file) ||
  file.startsWith('convex/_generated/') ||
  file === 'src/routeTree.gen.ts' ||
  file.startsWith('tooling/lint-canaries/')

describe('lint-disable ratchet', () => {
  it('never lets the count of a file grow past its baseline', () => {
    const grown = repoFiles()
      .filter((file) => CODE.test(file) && !SKIP(file))
      .map((file) => ({ file, count: countDirectives(read(file)), allowed: BASELINE[file] ?? 0 }))
      .filter((row) => row.count > row.allowed)
    expect(grown).toEqual([])
  })

  it('starts with an empty baseline', () => {
    expect(Object.keys(BASELINE)).toEqual([])
  })

  it('counts directives', () => {
    expect(countDirectives('// eslint-disable-next-line x\n// @ts-ignore')).toBe(2)
    expect(countDirectives('const a = 1')).toBe(0)
  })
})

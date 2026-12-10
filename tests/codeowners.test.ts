import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const claude = readFileSync(resolve(root, 'CLAUDE.md'), 'utf8')
const codeowners = readFileSync(resolve(root, '.github/CODEOWNERS'), 'utf8')

export function protectedPaths(text: string): string[] {
  const start = text.indexOf('## Protected paths')
  const end = text.indexOf('\n#', start + 1)
  const section = text.slice(start, end === -1 ? undefined : end)
  return [...section.matchAll(/^\|.*$/gm)]
    .flatMap((line) => [...line[0].matchAll(/`([^`]+)`/g)])
    .map((m) => m[1] ?? '')
}

export function ownerRules(text: string): string[][] {
  return text
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.trim().split(/\s+/))
}

export function covers(pattern: string, path: string): boolean {
  const base = `/${path}`
  return pattern === base || (base.endsWith('/') && pattern.startsWith(base))
}

export function uncovered(paths: readonly string[], patterns: readonly string[]): string[] {
  return paths.filter((path) => !patterns.some((pattern) => covers(pattern, path)))
}

export function stray(paths: readonly string[], patterns: readonly string[]): string[] {
  return patterns.filter((pattern) => !paths.some((path) => covers(pattern, path)))
}

const paths = protectedPaths(claude)
const rules = ownerRules(codeowners)
const patterns = rules.map(([pattern = '']) => pattern)

describe('CODEOWNERS', () => {
  it('reads the protected paths of CLAUDE.md', () => {
    expect(paths).toEqual(
      expect.arrayContaining(['.github/', 'convex/schema.ts', 'server/', 'docs/runbooks/']),
    )
  })

  it('gives each protected path of CLAUDE.md an owner', () => {
    expect(uncovered(paths, patterns)).toEqual([])
  })

  it('has no rule outside the protected paths of CLAUDE.md', () => {
    expect(stray(paths, patterns)).toEqual([])
  })

  it('gives every rule an owner, and protects itself', () => {
    expect(rules.every(([, ...owners]) => owners.length > 0)).toBe(true)
    expect(patterns).toContain('/.github/CODEOWNERS')
  })
})

describe('covers', () => {
  it('matches an exact file and a folder with its children', () => {
    expect(covers('/convex/schema.ts', 'convex/schema.ts')).toBe(true)
    expect(covers('/.github/workflows/', '.github/')).toBe(true)
    expect(covers('/server/', 'server/')).toBe(true)
  })

  it('does not match a file under a file path or another folder', () => {
    expect(covers('/convex/schema.ts', 'convex/lib/')).toBe(false)
    expect(covers('/src/', 'server/')).toBe(false)
  })
})

describe('uncovered and stray', () => {
  it('reports a protected path with no rule', () => {
    expect(uncovered(['ops/', 'server/'], ['/server/'])).toEqual(['ops/'])
  })

  it('reports a rule that no protected path lists', () => {
    expect(stray(['server/'], ['/server/', '/ops/'])).toEqual(['/ops/'])
  })
})

import { describe, expect, it } from 'vitest'
import { PUBLIC_FUNCTIONS } from '../convex/lib/publicAllowlist.ts'
import { read, repoFiles } from './helpers.ts'

const BUILDER = /export const (\w+) = (\w+)\(/g
const RAW_BUILDERS = ['query', 'mutation', 'action']
const PUBLIC_BUILDERS = ['publicQuery', 'publicMutation', 'publicAction']
const GUARDED_BUILDERS = [
  'authedQuery',
  'authedMutation',
  'authedAction',
  'allowedQuery',
  'allowedMutation',
]
const INTERNAL_BUILDERS = ['internalQuery', 'internalMutation', 'internalAction']

type Found = { id: string; builder: string; file: string }

export function scanConvex(files: Record<string, string>): Found[] {
  const found: Found[] = []
  for (const [file, text] of Object.entries(files)) {
    const module = file.replace(/^convex\//, '').replace(/\.ts$/, '')
    for (const [, name, builder] of text.matchAll(BUILDER)) {
      if (name && builder) found.push({ id: `${module}:${name}`, builder, file })
    }
  }
  return found
}

function isFunctionFile(file: string): boolean {
  return (
    file.startsWith('convex/') &&
    file.endsWith('.ts') &&
    !file.startsWith('convex/_generated/') &&
    !file.startsWith('convex/lib/') &&
    !file.startsWith('convex/rules/') &&
    !file.endsWith('.test.ts') &&
    !file.endsWith('schema.ts')
  )
}

const files = Object.fromEntries(
  repoFiles()
    .filter(isFunctionFile)
    .map((f) => [f, read(f)]),
)
const found = scanConvex(files)

describe('Convex authorization coverage', () => {
  it('finds the public query of the template', () => {
    expect(found.map((f) => f.id)).toContain('hello:greeting')
  })

  it('never builds a function from a raw builder', () => {
    const raw = found.filter((f) => RAW_BUILDERS.includes(f.builder))
    expect(raw.map((f) => f.id)).toEqual([])
  })

  it('uses only a known builder for each function', () => {
    const known = [...PUBLIC_BUILDERS, ...GUARDED_BUILDERS, ...INTERNAL_BUILDERS]
    expect(found.filter((f) => !known.includes(f.builder)).map((f) => f.id)).toEqual([])
  })

  it('lists each public function in the allowlist', () => {
    const publicIds = found.filter((f) => PUBLIC_BUILDERS.includes(f.builder)).map((f) => f.id)
    expect([...publicIds].sort()).toEqual([...PUBLIC_FUNCTIONS].sort())
  })

  it('detects a raw builder and an unlisted public function in fixtures', () => {
    const fixture = scanConvex({
      'convex/bad.ts': 'export const leak = query({})\nexport const open = publicMutation({})',
    })
    expect(fixture.filter((f) => RAW_BUILDERS.includes(f.builder)).map((f) => f.id)).toEqual([
      'bad:leak',
    ])
    expect(fixture.filter((f) => PUBLIC_BUILDERS.includes(f.builder)).map((f) => f.id)).toEqual([
      'bad:open',
    ])
  })
})

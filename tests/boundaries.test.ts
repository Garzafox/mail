import { describe, expect, it } from 'vitest'
import {
  AREAS,
  areaOf,
  type Import,
  importsOfSource,
  MAY_IMPORT,
  readAllowList,
  report,
  scanImports,
  sourceFiles,
  specifiersOf,
  unknownFiles,
  unknownTargets,
  violations,
} from '../scripts/boundary-scan'
import { compareToAllowList } from '../scripts/table-owner-scan'

const ALLOW_LIST_MAX = 0

const total = (list: Record<string, Record<string, number>>): number =>
  Object.values(list).reduce((sum, row) => sum + Object.values(row).reduce((a, b) => a + b, 0), 0)

const imports = (file: string, ...specifiers: string[]): Import[] =>
  importsOfSource(file, specifiers)

const refused = (file: string, specifier: string): string[] =>
  Object.keys(violations(imports(file, specifier))[file] ?? {})

describe('the area table', () => {
  it('lets each area import itself', () => {
    expect(AREAS.filter((area) => !MAY_IMPORT[area].includes(area))).toEqual([])
  })

  it('maps a file to its area', () => {
    expect(areaOf('convex/people/users.ts')).toBe('convex')
    expect(areaOf('convex/lib/time.ts')).toBe('convex/lib')
    expect(areaOf('convex/rules/people/age.ts')).toBe('convex/rules')
    expect(areaOf('convex/_generated/api.d.ts')).toBe('convex/_generated')
    expect(areaOf('src/global/env.ts')).toBe('src')
    expect(areaOf('eslint-rules/no-comments.ts')).toBe('eslint-rules')
    expect(areaOf('.github/actions/owner-path-check/check.ts')).toBe('github')
    expect(areaOf('vite.config.ts')).toBe('root')
    expect(areaOf('newArea/a.ts')).toBeNull()
    expect(areaOf('scripts/perf/report.test.ts')).toBe('tests')
    expect(areaOf('src/global/env.test.ts')).toBe('tests')
  })

  it('reads import, export, dynamic import and require, and skips a comment', () => {
    const code =
      "import a from './a'\nexport * from '../b'\nimport type { C } from '../c'\nconst d = await import('./d')\nconst e = require('./e')\nimport '../side'\n// import x from './comment'\n/* from './block' */\n"
    expect(specifiersOf(code)).toEqual(['./a', '../b', '../c', './d', './e', '../side'])
  })

  it('ignores a package import and follows the #convex alias', () => {
    const found = imports('src/global/a.ts', 'react', 'node:fs', '#convex/lib/env', '../hooks/x')
    expect(found.map((i) => i.to)).toEqual(['convex/lib', 'src'])
  })
})

describe('the rules, each with a canary that must fail', () => {
  it('convex never imports src', () => {
    expect(refused('convex/fake.ts', '../src/global/env')).toEqual(['src'])
    expect(refused('convex/lib/fake.ts', '../../src/global/env')).toEqual(['src'])
    expect(refused('convex/rules/fake.ts', '../../src/global/env')).toEqual(['src'])
  })

  it('convex never imports server, scripts, e2e, tests or tooling', () => {
    for (const target of [
      'server/config',
      'scripts/boundary-scan',
      'e2e/smoke',
      'tests/helpers',
      'tooling/x',
    ]) {
      expect(refused('convex/fake.ts', `../${target}`)).toHaveLength(1)
    }
  })

  it('src imports only src and the shared part of convex', () => {
    expect(refused('src/global/fake.ts', '../../convex/greetings')).toEqual(['convex'])
    expect(refused('src/global/fake.ts', '../../server/config')).toEqual(['server'])
    expect(refused('src/global/fake.ts', '../../scripts/boundary-scan')).toEqual(['scripts'])
    expect(refused('src/global/fake.ts', '../../e2e/smoke')).toEqual(['e2e'])
    expect(refused('src/global/fake.ts', '../../tests/helpers')).toEqual(['tests'])
    expect(refused('src/global/fake.ts', '../../convex/lib/time')).toEqual([])
    expect(refused('src/global/fake.ts', '../../convex/_generated/api')).toEqual([])
  })

  it('server imports only server', () => {
    expect(refused('server/fake.ts', '../src/global/env')).toEqual(['src'])
    expect(refused('server/fake.ts', '../convex/lib/time')).toEqual(['convex/lib'])
    expect(refused('server/fake.ts', '../scripts/boundary-scan')).toEqual(['scripts'])
    expect(refused('server/fake.ts', './config')).toEqual([])
  })

  it('scripts never imports src or tests', () => {
    expect(refused('scripts/fake.ts', '../src/global/env')).toEqual(['src'])
    expect(refused('scripts/fake.ts', '../tests/helpers')).toEqual(['tests'])
    expect(refused('scripts/fake.ts', '../server/config.ts')).toEqual([])
    expect(refused('scripts/fake.ts', '../convex/lib/env.ts')).toEqual([])
    expect(refused('scripts/fake.ts', '../convex/greetings')).toEqual(['convex'])
  })

  it('e2e never imports src, server, scripts or tests, and only the shared part of convex', () => {
    expect(refused('e2e/fake.ts', '../src/global/env')).toEqual(['src'])
    expect(refused('e2e/fake.ts', '../server/config')).toEqual(['server'])
    expect(refused('e2e/fake.ts', '../scripts/boundary-scan')).toEqual(['scripts'])
    expect(refused('e2e/fake.ts', '../tests/helpers')).toEqual(['tests'])
    expect(refused('e2e/fake.ts', '../convex/greetings')).toEqual(['convex'])
    expect(refused('e2e/fake.ts', '../convex/rules/age')).toEqual([])
  })

  it('tooling, eslint-rules and github import only themselves', () => {
    expect(refused('tooling/fake.ts', '../src/global/env')).toEqual(['src'])
    expect(refused('eslint-rules/fake.ts', '../convex/lib/time')).toEqual(['convex/lib'])
    expect(refused('.github/actions/fake.ts', '../../convex/lib/time')).toEqual(['convex/lib'])
  })

  it('tests may import every area', () => {
    for (const target of [
      'src/global/env',
      'convex/greetings',
      'server/config',
      'scripts/boundary-scan',
      'e2e/smoke',
      '.github/actions/x',
    ]) {
      expect(refused('tests/fake.test.ts', `../${target}`)).toEqual([])
    }
  })

  it('a file in a folder that is no area is reported (canary)', () => {
    expect(unknownFiles(['src/a.ts', 'newArea/a.ts', 'vite.config.ts'])).toEqual(['newArea/a.ts'])
  })

  it('an import of a folder that is no area is reported (canary)', () => {
    expect(unknownTargets(imports('src/fake.ts', '../newArea/a'))).toEqual([
      'src/fake.ts ../newArea/a',
    ])
  })

  it('prints a line for a new violation, a stale entry and an unknown file', () => {
    const found = violations(imports('src/fake.ts', '../server/config'))
    expect(report(found, {}, ['newArea/a.ts'])).toEqual([
      'src/fake.ts: import of server 1 times, 0 allowed. Move the code to an allowed area.',
      'newArea/a.ts: belongs to no area. Add the folder to AREAS.',
    ])
    expect(report({}, { 'src/fake.ts': { server: 1 } }, [])).toEqual([
      'src/fake.ts: import of server 0 times, 1 allowed. Run --update.',
    ])
  })
})

describe('the repository', () => {
  const files = sourceFiles()
  const found = scanImports(files)

  it('places each source file in an area', () => {
    expect(unknownFiles(files)).toEqual([])
  })

  it('places each imported file in an area', () => {
    expect(unknownTargets(found)).toEqual([])
  })

  it('has no import against the area table, except the imports on the allow-list', () => {
    expect(compareToAllowList(violations(found), readAllowList()).added).toEqual([])
  })

  it('has no allow-list entry for an import that is gone. Run node scripts/boundary-scan-cli.ts --update', () => {
    expect(compareToAllowList(violations(found), readAllowList()).stale).toEqual([])
  })

  it('has an allow-list that is not longer than it was: remove an import, never add one', () => {
    expect(total(readAllowList())).toBeLessThanOrEqual(ALLOW_LIST_MAX)
  })
})

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { type AllowList, compareToAllowList } from './table-owner-scan.ts'

export const ALLOW_LIST_PATH = 'tests/boundaries.allow.json'

export const AREAS = [
  'convex/_generated',
  'convex/lib',
  'convex/rules',
  'convex',
  'src',
  'server',
  'scripts',
  'e2e',
  'tests',
  'tooling',
  'eslint-rules',
  'github',
  'root',
] as const

export type Area = (typeof AREAS)[number]

const CONVEX_AREAS = [
  'convex/_generated',
  'convex/lib',
  'convex/rules',
  'convex',
] as const satisfies readonly Area[]
const SHARED_CONVEX = [
  'convex/_generated',
  'convex/lib',
  'convex/rules',
] as const satisfies readonly Area[]

export const MAY_IMPORT: Readonly<Record<Area, readonly Area[]>> = {
  'convex/_generated': CONVEX_AREAS,
  'convex/lib': CONVEX_AREAS,
  'convex/rules': CONVEX_AREAS,
  convex: CONVEX_AREAS,
  src: ['src', ...SHARED_CONVEX],
  server: ['server'],
  scripts: ['scripts', 'server', 'e2e', 'root', ...SHARED_CONVEX],
  e2e: ['e2e', ...SHARED_CONVEX],
  tests: AREAS,
  tooling: ['tooling'],
  'eslint-rules': ['eslint-rules'],
  github: ['github'],
  root: [
    'root',
    'eslint-rules',
    'tooling',
    'server',
    'src',
    'scripts',
    'e2e',
    'tests',
    ...CONVEX_AREAS,
  ],
}

export type Import = {
  file: string
  from: Area | null
  to: Area | null
  specifier: string
  target: string
}

const ROOT = resolve(import.meta.dirname, '..')
const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|mjs|cjs|js)$/
const NOT_SCANNED = /^(?:convex\/_generated\/|tooling\/lint-canaries\/)/
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g
const COMMENT = /\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/[^\n]*/g

const isArea = (name: string): name is Area => AREAS.some((area) => area === name)

const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/

function convexAreaOf(second: string): Area {
  if (second === '_generated') return 'convex/_generated'
  if (second === 'lib' || second === 'rules') return `convex/${second}`
  return 'convex'
}

export function areaOf(file: string): Area | null {
  if (TEST_FILE.test(file)) return 'tests'
  const [first = '', second = ''] = file.split('/')
  if (first === 'convex') return convexAreaOf(second)
  if (first === '.github') return 'github'
  if (!file.includes('/')) return 'root'
  return isArea(first) && first !== 'github' && first !== 'root' ? first : null
}

export function resolveImport(file: string, specifier: string): string | null {
  if (specifier.startsWith('#convex/')) return `convex/${specifier.slice('#convex/'.length)}`
  if (!specifier.startsWith('.')) return null
  return posix.normalize(posix.join(dirname(file), specifier))
}

export function specifiersOf(code: string): string[] {
  return [...code.replace(COMMENT, '').matchAll(SPECIFIER)].map((m) => m[2] ?? '')
}

export function importsOfSource(file: string, specifiers: readonly string[]): Import[] {
  return specifiers.flatMap((specifier) => {
    const target = resolveImport(file, specifier)
    return target === null
      ? []
      : [{ file, from: areaOf(file), to: areaOf(target), specifier, target }]
  })
}

export const mayImport = (from: Area, to: Area): boolean => MAY_IMPORT[from].includes(to)

export function violations(imports: readonly Import[]): AllowList {
  const counts: AllowList = {}
  for (const { file, from, to } of imports) {
    if (from === null || to === null || mayImport(from, to)) continue
    const row = counts[file] ?? {}
    row[to] = (row[to] ?? 0) + 1
    counts[file] = row
  }
  return counts
}

export const unknownFiles = (files: readonly string[]): string[] =>
  files.filter((file) => areaOf(file) === null)

export const unknownTargets = (imports: readonly Import[]): string[] => [
  ...new Set(
    imports
      .filter((i) => i.from !== null && i.from !== 'tests' && i.to === null)
      .map((i) => `${i.file} ${i.specifier}`),
  ),
]

export function sourceFiles(): string[] {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((file) => SOURCE_FILE.test(file) && !NOT_SCANNED.test(file))
}

export const scanImports = (files: readonly string[] = sourceFiles()): Import[] =>
  files.flatMap((file) =>
    importsOfSource(file, specifiersOf(readFileSync(resolve(ROOT, file), 'utf8'))),
  )

function isCounts(value: unknown): value is Record<string, number> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((n) => typeof n === 'number')
  )
}

function isAllowList(value: unknown): value is AllowList {
  return typeof value === 'object' && value !== null && Object.values(value).every(isCounts)
}

export function readAllowList(): AllowList {
  const parsed: unknown = JSON.parse(readFileSync(resolve(ROOT, ALLOW_LIST_PATH), 'utf8'))
  if (!isAllowList(parsed)) throw new Error('ALLOW_LIST_SHAPE')
  return parsed
}

export function report(found: AllowList, allowed: AllowList, files: readonly string[]): string[] {
  const { added, stale } = compareToAllowList(found, allowed)
  return [
    ...added.map(
      (e) =>
        `${e.file}: import of ${e.key} ${e.found} times, ${e.allowed} allowed. Move the code to an allowed area.`,
    ),
    ...stale.map(
      (e) => `${e.file}: import of ${e.key} ${e.found} times, ${e.allowed} allowed. Run --update.`,
    ),
    ...unknownFiles(files).map((file) => `${file}: belongs to no area. Add the folder to AREAS.`),
  ]
}

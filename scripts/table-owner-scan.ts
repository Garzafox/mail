import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import type { TableNames } from '../convex/_generated/dataModel'
import { TABLE_OWNERS } from '../convex/lib/tableOwners.ts'

export const ALLOW_LIST_PATH = 'tests/tableOwners.allow.json'

export const WRITE_OPS = ['insert', 'patch', 'replace', 'delete'] as const
export type WriteOp = (typeof WRITE_OPS)[number]

export type DbWrite = { file: string; op: WriteOp; table: TableNames | null }

export type AllowList = Record<string, Record<string, number>>

const ROOT = resolve(import.meta.dirname, '..')
const TSCONFIG = resolve(ROOT, 'convex/tsconfig.json')
const QUOTED_NAME = /"(\w+)"/g
const NOT_SCANNED = /^convex\/_generated\/|\.test\.ts$/

const isWriteOp = (name: string): name is WriteOp => WRITE_OPS.some((op) => op === name)
const isTable = (name: string): name is TableNames => Object.hasOwn(TABLE_OWNERS, name)

function loadProgram(): ts.Program {
  const config = ts.readConfigFile(TSCONFIG, (path) => ts.sys.readFile(path))
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, resolve(ROOT, 'convex'))
  return ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options })
}

function writesOfCall(checker: ts.TypeChecker, file: string, node: ts.Node): DbWrite[] {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return []
  const op = node.expression.name.text
  const first = node.arguments[0]
  if (!isWriteOp(op) || !first) return []
  const target = checker.typeToString(checker.getTypeAtLocation(node.expression.expression))
  if (!target.includes('DatabaseWriter')) return []
  const names = [
    ...new Set(
      [...checker.typeToString(checker.getTypeAtLocation(first)).matchAll(QUOTED_NAME)].map(
        (m) => m[1] ?? '',
      ),
    ),
  ]
  const tables = names.filter(isTable)
  if (tables.length === 0 || tables.length !== names.length) return [{ file, op, table: null }]
  return tables.map((table) => ({ file, op, table }))
}

function writesOfFile(program: ts.Program, file: string): DbWrite[] {
  const source = program.getSourceFile(resolve(ROOT, file))
  const checker = program.getTypeChecker()
  const writes: DbWrite[] = []
  const visit = (node: ts.Node): void => {
    writes.push(...writesOfCall(checker, file, node))
    ts.forEachChild(node, visit)
  }
  if (source) visit(source)
  return writes
}

function convexFiles(): string[] {
  return execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'convex'],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => file.endsWith('.ts') && !NOT_SCANNED.test(file))
}

export function scanDbWrites(): DbWrite[] {
  const program = loadProgram()
  return convexFiles().flatMap((file) => writesOfFile(program, file))
}

export function isOwner(file: string, table: TableNames): boolean {
  return file.replace(/^convex\//, '') === TABLE_OWNERS[table]
}

export function nonOwnerWrites(writes: DbWrite[]): AllowList {
  const counts: AllowList = {}
  for (const { file, op, table } of writes) {
    if (table === null || isOwner(file, table)) continue
    const row = counts[file] ?? {}
    row[`${table}:${op}`] = (row[`${table}:${op}`] ?? 0) + 1
    counts[file] = row
  }
  return counts
}

export const unresolvedWrites = (writes: DbWrite[]): string[] => [
  ...new Set(writes.filter((w) => w.table === null).map((w) => `${w.file} ${w.op}`)),
]

type Entry = { file: string; key: string; found: number; allowed: number }

function flatten(list: AllowList): Map<string, number> {
  const flat = new Map<string, number>()
  for (const [file, row] of Object.entries(list))
    for (const [key, count] of Object.entries(row)) flat.set(`${file}\0${key}`, count)
  return flat
}

export function compareToAllowList(
  found: AllowList,
  allowed: AllowList,
): { added: Entry[]; stale: Entry[] } {
  const foundFlat = flatten(found)
  const allowedFlat = flatten(allowed)
  const ids = new Set([...foundFlat.keys(), ...allowedFlat.keys()])
  const all = [...ids].map((id): Entry => {
    const [file = '', key = ''] = id.split('\0')
    return { file, key, found: foundFlat.get(id) ?? 0, allowed: allowedFlat.get(id) ?? 0 }
  })
  return {
    added: all.filter((e) => e.found > e.allowed),
    stale: all.filter((e) => e.found < e.allowed),
  }
}

export function lowered(found: AllowList, allowed: AllowList): AllowList {
  const next: AllowList = {}
  for (const [file, row] of Object.entries(allowed)) {
    for (const [key, count] of Object.entries(row)) {
      const kept = Math.min(count, found[file]?.[key] ?? 0)
      if (kept > 0) next[file] = { ...next[file], [key]: kept }
    }
  }
  return next
}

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

export function report(found: AllowList, allowed: AllowList): string[] {
  const { added, stale } = compareToAllowList(found, allowed)
  return [
    ...added.map(
      (e) =>
        `${e.file}: ${e.key} ${e.found} writes, ${e.allowed} allowed. Call the owner function instead.`,
    ),
    ...stale.map(
      (e) => `${e.file}: ${e.key} ${e.found} writes, ${e.allowed} allowed. Run --update.`,
    ),
  ]
}

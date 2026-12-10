import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { mayWrite, ownerOf, TABLE_OWNERS } from '../convex/lib/tableOwners'
import schema from '../convex/schema'
import {
  compareToAllowList,
  type DbWrite,
  isOwner,
  lowered,
  nonOwnerWrites,
  readAllowList,
  report,
  scanDbWrites,
  unresolvedWrites,
} from '../scripts/table-owner-scan'

const CONVEX = join(import.meta.dirname, '..', 'convex')
const FIXTURE = join(CONVEX, 'zzScanFixture.ts')

const FOREIGN_WRITE = `import type { MutationCtx } from './_generated/server'
export async function bad(ctx: MutationCtx) {
  await ctx.db.insert('greetings', { message: 'x' })
}
`

const UNKNOWN_TABLE = `import type { MutationCtx } from './_generated/server'
export async function bad(ctx: MutationCtx, table: string) {
  await ctx.db.insert(table, {})
}
`

describe('the owner map', () => {
  it('names an owner for each table of the schema and for nothing else', () => {
    expect(Object.keys(TABLE_OWNERS).sort()).toEqual(Object.keys(schema.tables).sort())
  })

  it('names owner modules that sit in the writes folder and exist', () => {
    const files = import.meta.glob('../convex/writes/*.ts')
    const missing = Object.values(TABLE_OWNERS).filter((owner) => !(`../convex/${owner}` in files))
    expect(missing).toEqual([])
  })

  it('lets the owner file write and refuses another file', () => {
    expect(ownerOf('greetings')).toBe('writes/greetings.ts')
    expect(mayWrite('writes/greetings.ts', 'greetings')).toBe(true)
    expect(mayWrite('hello.ts', 'greetings')).toBe(false)
  })
})

describe('the write rules', () => {
  const write = (file: string, table: DbWrite['table'], op: DbWrite['op'] = 'patch'): DbWrite => ({
    file,
    op,
    table,
  })

  it('counts a write outside the owner and skips a write inside it', () => {
    const writes = [
      write('convex/writes/greetings.ts', 'greetings'),
      write('convex/hello.ts', 'greetings'),
      write('convex/hello.ts', 'greetings'),
    ]
    expect(nonOwnerWrites(writes)).toEqual({ 'convex/hello.ts': { 'greetings:patch': 2 } })
  })

  it('reports a write whose table it cannot resolve', () => {
    expect(
      unresolvedWrites([
        write('convex/a.ts', null, 'delete'),
        write('convex/writes/greetings.ts', 'greetings'),
      ]),
    ).toEqual(['convex/a.ts delete'])
  })

  it('treats an owner as an exact file match', () => {
    expect(isOwner('convex/writes/greetings.ts', 'greetings')).toBe(true)
    expect(isOwner('convex/writes/greetings2.ts', 'greetings')).toBe(false)
  })

  it('refuses a new violation and a stale allow-list entry', () => {
    const allowed = { 'convex/a.ts': { 'greetings:patch': 2, 'greetings:delete': 1 } }
    const found = {
      'convex/a.ts': { 'greetings:patch': 3 },
      'convex/b.ts': { 'greetings:insert': 1 },
    }
    const { added, stale } = compareToAllowList(found, allowed)
    expect(added.map((e) => `${e.file} ${e.key}`).sort()).toEqual([
      'convex/a.ts greetings:patch',
      'convex/b.ts greetings:insert',
    ])
    expect(stale.map((e) => `${e.file} ${e.key}`)).toEqual(['convex/a.ts greetings:delete'])
    expect(report(found, allowed)).toHaveLength(3)
  })

  it('lowers the allow-list and never raises it', () => {
    const allowed = { 'convex/a.ts': { 'greetings:patch': 3, 'greetings:delete': 1 } }
    const found = {
      'convex/a.ts': { 'greetings:patch': 2 },
      'convex/b.ts': { 'greetings:insert': 1 },
    }
    expect(lowered(found, allowed)).toEqual({ 'convex/a.ts': { 'greetings:patch': 2 } })
  })
})

describe('the scan', () => {
  afterEach(() => {
    rmSync(FIXTURE, { force: true })
  })

  it('fails on a write outside the owner', () => {
    writeFileSync(FIXTURE, FOREIGN_WRITE)
    const found = nonOwnerWrites(scanDbWrites())
    expect(found['convex/zzScanFixture.ts']).toEqual({ 'greetings:insert': 1 })
    expect(compareToAllowList(found, readAllowList()).added).not.toEqual([])
  }, 60_000)

  it('fails on a write to a table that has no owner', () => {
    writeFileSync(FIXTURE, UNKNOWN_TABLE)
    expect(unresolvedWrites(scanDbWrites())).toEqual(['convex/zzScanFixture.ts insert'])
  }, 60_000)
})

describe('the repository', () => {
  let writes: DbWrite[] = []

  beforeAll(() => {
    writes = scanDbWrites()
  }, 60_000)

  it('resolves the table of every db.insert, db.patch, db.replace and db.delete call', () => {
    expect(unresolvedWrites(writes)).toEqual([])
  })

  it('has no write outside the owner of its table, except the calls on the allow-list', () => {
    expect(compareToAllowList(nonOwnerWrites(writes), readAllowList()).added).toEqual([])
  })

  it('has no allow-list entry for a write that is gone. Run node scripts/table-owner-scan-cli.ts --update', () => {
    expect(compareToAllowList(nonOwnerWrites(writes), readAllowList()).stale).toEqual([])
  })
})

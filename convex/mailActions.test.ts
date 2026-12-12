import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { DAY_MS } from './lib/time'
import { inbound, msgId, OWNER, threadKey } from './mailFixtures'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const OPTS = { numItems: 10, cursor: null }
const T0 = 1796083200000

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', OWNER)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

function raw() {
  return convexTest(schema, modules)
}

function owner() {
  return raw().withIdentity({ subject: 's1', email: OWNER, emailVerified: true })
}

async function listIds(t: ReturnType<typeof owner>, folder: 'inbox' | 'archive' | 'trash') {
  const page = await t.query(api.mail.listFolder, { folder, paginationOpts: OPTS })
  return page.page.map((m) => m.messageId)
}

describe('guards on the write functions', () => {
  it('refuses a caller without a session and a session of another account', async () => {
    const args = { threadId: threadKey('a'), from: 'inbox' } as const
    await expect(raw().mutation(api.mail.archiveThread, args)).rejects.toThrow('UNAUTHENTICATED')
    const other = raw().withIdentity({
      subject: 's2',
      email: 'other@example.test',
      emailVerified: true,
    })
    await expect(other.mutation(api.mail.trashThread, args)).rejects.toThrow('FORBIDDEN')
    await expect(
      other.mutation(api.mail.markThreadRead, { threadId: threadKey('a') }),
    ).rejects.toThrow('FORBIDDEN')
  })
})

describe('mail:markThreadRead', () => {
  it('marks each message read and zeroes the unread count once', async () => {
    const t = owner()
    await t.mutation(internal.ingest.storeMessage, inbound('root', { sortAt: 1 }))
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('r1', { inReplyTo: msgId('root'), sortAt: 2 }),
    )
    const before = await t.query(api.mail.getThread, { threadId: threadKey('root') })
    expect(before?.thread.unreadCount).toBe(2)
    expect(await t.mutation(api.mail.markThreadRead, { threadId: threadKey('root') })).toBe(2)
    expect(await t.mutation(api.mail.markThreadRead, { threadId: threadKey('root') })).toBe(0)
    const after = await t.query(api.mail.getThread, { threadId: threadKey('root') })
    expect(after?.thread.unreadCount).toBe(0)
    expect(after?.messages.every((m) => m.message.isRead)).toBe(true)
  })
})

describe('archive, trash and restore', () => {
  it('moves a thread between folders and keeps the order of the others', async () => {
    const t = owner()
    await t.mutation(internal.ingest.storeMessage, inbound('a', { sortAt: 1 }))
    await t.mutation(internal.ingest.storeMessage, inbound('b', { sortAt: 2 }))
    const key = { threadId: threadKey('a'), from: 'inbox' } as const
    expect(await t.mutation(api.mail.archiveThread, key)).toBe(1)
    expect(await listIds(t, 'inbox')).toEqual([msgId('b')])
    expect(await listIds(t, 'archive')).toEqual([msgId('a')])
    expect(await t.mutation(api.mail.archiveThread, key)).toBe(0)
    expect(await t.mutation(api.mail.trashThread, { ...key, from: 'archive' })).toBe(1)
    expect(await listIds(t, 'trash')).toEqual([msgId('a')])
    expect(await t.mutation(api.mail.restoreThread, { ...key, from: 'trash' })).toBe(1)
    expect(await listIds(t, 'inbox')).toEqual([msgId('b'), msgId('a')])
  })

  it('restores a sent message to the sent folder', async () => {
    const t = owner()
    await t.mutation(internal.ingest.storeMessage, inbound('o', { direction: 'outbound' }))
    const key = { threadId: threadKey('o'), from: 'sent' } as const
    await t.mutation(api.mail.trashThread, key)
    await t.mutation(api.mail.restoreThread, { ...key, from: 'trash' })
    const sent = await t.query(api.mail.listFolder, { folder: 'sent', paginationOpts: OPTS })
    expect(sent.page).toHaveLength(1)
  })
})

describe('mailCleanup:purgeTrash (30 day cleanup)', () => {
  async function trashAt(t: ReturnType<typeof owner>, key: string, when: number) {
    vi.useFakeTimers()
    vi.setSystemTime(when)
    await t.mutation(internal.ingest.storeMessage, inbound(key, { sortAt: when }))
    await t.mutation(api.mail.trashThread, { threadId: threadKey(key), from: 'inbox' })
    vi.useRealTimers()
  }

  it('deletes messages trashed 30 days ago and keeps newer ones', async () => {
    const t = owner()
    await trashAt(t, 'old', T0)
    await trashAt(t, 'edge', T0 + 1 * DAY_MS)
    await trashAt(t, 'new', T0 + 10 * DAY_MS)
    vi.useFakeTimers()
    vi.setSystemTime(T0 + 31 * DAY_MS)
    expect(await t.mutation(internal.mailCleanup.purgeTrash, {})).toBe(2)
    expect(await listIds(t, 'trash')).toEqual([msgId('new')])
    expect(await t.query(api.mail.getThread, { threadId: threadKey('old') })).toBeNull()
  })

  it('keeps a message that is 29 days old', async () => {
    const t = owner()
    await trashAt(t, 'young', T0)
    vi.useFakeTimers()
    vi.setSystemTime(T0 + 29 * DAY_MS)
    expect(await t.mutation(internal.mailCleanup.purgeTrash, {})).toBe(0)
    expect(await listIds(t, 'trash')).toEqual([msgId('young')])
  })

  it('removes the attachment rows and files with the message', async () => {
    const t = owner()
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    const stored = await t.mutation(
      internal.ingest.storeMessage,
      inbound('att', {
        sortAt: T0,
        attachments: [{ fileName: 'a.txt', contentType: 'text/plain', size: 1 }],
      }),
    )
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(['x'])))
    const [attachmentId] = stored.attachmentIds
    if (attachmentId === undefined) throw new Error('no attachment')
    await t.mutation(internal.ingest.setAttachmentStored, { id: attachmentId, storageId })
    await t.mutation(api.mail.trashThread, { threadId: threadKey('att'), from: 'inbox' })
    vi.setSystemTime(T0 + 40 * DAY_MS)
    await t.mutation(internal.mailCleanup.purgeTrash, {})
    const left = await t.run(async (ctx) => ({
      rows: await ctx.db.query('attachments').collect(),
      file: await ctx.storage.getUrl(storageId),
    }))
    expect(left.rows).toEqual([])
    expect(left.file).toBeNull()
  })

  it('does nothing when the kill switch is set', async () => {
    const t = owner()
    await trashAt(t, 'old', T0)
    vi.stubEnv('FLAG_KILL_MAIL_PURGE_TRASH', '1')
    vi.useFakeTimers()
    vi.setSystemTime(T0 + 90 * DAY_MS)
    expect(await t.mutation(internal.mailCleanup.purgeTrash, {})).toBe(0)
    expect(await listIds(t, 'trash')).toEqual([msgId('old')])
  })

  it('shrinks a thread when one of its messages is purged', async () => {
    const t = owner()
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    await t.mutation(internal.ingest.storeMessage, inbound('root', { sortAt: T0 }))
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('r1', { inReplyTo: msgId('root'), sortAt: T0 + 1 }),
    )
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query('messages')
        .withIndex('by_message_id', (q) => q.eq('messageId', msgId('r1')))
        .first()
      if (row) await ctx.db.patch(row._id, { folder: 'trash', trashedAt: T0 })
    })
    vi.setSystemTime(T0 + 31 * DAY_MS)
    await t.mutation(internal.mailCleanup.purgeTrash, {})
    const view = await t.query(api.mail.getThread, { threadId: threadKey('root') })
    expect(view?.thread.messageCount).toBe(1)
    expect(view?.thread.unreadCount).toBe(1)
  })
})

describe('mailCleanup:purgeOrphanUploads (orphan file cleanup)', () => {
  async function store(t: ReturnType<typeof owner>, when: number) {
    vi.useFakeTimers()
    vi.setSystemTime(when)
    const id = await t.run((ctx) => ctx.storage.store(new Blob(['x'])))
    vi.useRealTimers()
    return id
  }

  async function exists(t: ReturnType<typeof owner>, id: Awaited<ReturnType<typeof store>>) {
    return t.run(async (ctx) => (await ctx.storage.getUrl(id)) !== null)
  }

  function runAt(t: ReturnType<typeof owner>, when: number) {
    vi.useFakeTimers()
    vi.setSystemTime(when)
    return t.mutation(internal.mailCleanup.purgeOrphanUploads, {})
  }

  it('deletes an old file without a row and keeps a young one', async () => {
    const t = owner()
    const old = await store(t, T0)
    const young = await store(t, T0 + DAY_MS + 1000)
    expect(await runAt(t, T0 + DAY_MS + 5000)).toBe(1)
    expect(await exists(t, old)).toBe(false)
    expect(await exists(t, young)).toBe(true)
  })

  it('keeps an old file that an attachment row or a body field uses', async () => {
    const t = owner()
    const stored = await t.mutation(
      internal.ingest.storeMessage,
      inbound('keep', {
        sortAt: T0,
        attachments: [{ fileName: 'a.txt', contentType: 'text/plain', size: 1 }],
      }),
    )
    const attached = await store(t, T0)
    const body = await store(t, T0)
    const [attachmentId] = stored.attachmentIds
    if (attachmentId === undefined) throw new Error('no attachment')
    await t.mutation(internal.ingest.setAttachmentStored, { id: attachmentId, storageId: attached })
    await t.run(async (ctx) => {
      const row = await ctx.db.query('messages').first()
      if (row === null) throw new Error('no message')
      await ctx.db.patch(row._id, { bodyTextFile: body })
    })
    expect(await runAt(t, T0 + 2 * DAY_MS)).toBe(0)
    expect(await exists(t, attached)).toBe(true)
    expect(await exists(t, body)).toBe(true)
  })

  it('does nothing when the kill switch is set', async () => {
    const t = owner()
    const old = await store(t, T0)
    vi.stubEnv('FLAG_KILL_MAIL_PURGE_ORPHAN_UPLOADS', '1')
    expect(await runAt(t, T0 + 2 * DAY_MS)).toBe(0)
    expect(await exists(t, old)).toBe(true)
  })

  it('scans one page of 100 files and schedules the next page', async () => {
    const t = owner()
    for (let i = 0; i < 101; i += 1) await store(t, T0 + i)
    expect(await runAt(t, T0 + 2 * DAY_MS)).toBe(100)
    const left = await t.run((ctx) => ctx.db.system.query('_storage').collect())
    expect(left).toHaveLength(1)
  })
})

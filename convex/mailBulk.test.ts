import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { MAIL_LIMITS } from './lib/mailLimits'
import { inbound, OWNER, threadKey } from './mailFixtures'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const OPTS = { numItems: 10, cursor: null }

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', OWNER)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

function owner() {
  return convexTest(schema, modules).withIdentity({
    subject: 's1',
    email: OWNER,
    emailVerified: true,
  })
}

type Owner = ReturnType<typeof owner>

async function store(t: Owner, name: string, sortAt: number) {
  await t.mutation(internal.ingest.storeMessage, inbound(name, { sortAt }))
}

async function names(t: Owner, folder: 'inbox' | 'archive' | 'trash', unreadOnly?: boolean) {
  const page = await t.query(api.mail.listFolder, {
    folder,
    paginationOpts: OPTS,
    ...(unreadOnly === undefined ? {} : { unreadOnly }),
  })
  return page.page.map((m) => m.subject)
}

describe('mail:markThreadUnread', () => {
  it('marks the newest received message unread and raises the thread count once', async () => {
    const t = owner()
    await store(t, 'a', 1)
    await t.mutation(api.mail.markThreadRead, { threadId: threadKey('a') })
    expect(await t.mutation(api.mail.markThreadUnread, { threadId: threadKey('a') })).toBe(1)
    expect(await t.mutation(api.mail.markThreadUnread, { threadId: threadKey('a') })).toBe(0)
    const view = await t.query(api.mail.getThread, { threadId: threadKey('a') })
    expect(view?.thread.unreadCount).toBe(1)
  })

  it('does nothing for an unknown thread', async () => {
    expect(await owner().mutation(api.mail.markThreadUnread, { threadId: threadKey('x') })).toBe(0)
  })

  it('refuses a caller without a session', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.mail.markThreadUnread, { threadId: threadKey('a') }),
    ).rejects.toThrow('UNAUTHENTICATED')
  })
})

describe('mail:bulkThreads', () => {
  it('archives and trashes many threads in one call', async () => {
    const t = owner()
    for (const [i, name] of ['a', 'b', 'c'].entries()) await store(t, name, i + 1)
    const from = 'inbox' as const
    const first = await t.mutation(api.mail.bulkThreads, {
      threadIds: [threadKey('a'), threadKey('b'), threadKey('a')],
      from,
      action: 'archive',
    })
    expect(first).toBe(2)
    expect(await names(t, 'archive')).toHaveLength(2)
    const second = await t.mutation(api.mail.bulkThreads, {
      threadIds: [threadKey('c')],
      from,
      action: 'trash',
    })
    expect(second).toBe(1)
    expect(await names(t, 'trash')).toHaveLength(1)
    expect(await names(t, 'inbox')).toHaveLength(0)
  })

  it('marks many threads unread', async () => {
    const t = owner()
    await store(t, 'a', 1)
    await store(t, 'b', 2)
    for (const name of ['a', 'b']) {
      await t.mutation(api.mail.markThreadRead, { threadId: threadKey(name) })
    }
    const changed = await t.mutation(api.mail.bulkThreads, {
      threadIds: [threadKey('a'), threadKey('b')],
      from: 'inbox',
      action: 'unread',
    })
    expect(changed).toBe(2)
    expect(await names(t, 'inbox', true)).toHaveLength(2)
  })

  it('refuses more threads than the bulk limit and changes nothing', async () => {
    const t = owner()
    await store(t, 'a', 1)
    const threadIds = Array.from({ length: MAIL_LIMITS.bulkThreads + 1 }, (_, i) =>
      threadKey(`t${String(i)}`),
    )
    await expect(
      t.mutation(api.mail.bulkThreads, { threadIds, from: 'inbox', action: 'trash' }),
    ).rejects.toThrow('BULK_TOO_LARGE')
    expect(await names(t, 'inbox')).toHaveLength(1)
  })

  it('refuses a caller without a session', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.mail.bulkThreads, { threadIds: [], from: 'inbox', action: 'trash' }),
    ).rejects.toThrow('UNAUTHENTICATED')
  })
})

describe('mail:listFolder with unreadOnly', () => {
  it('lists only unread messages', async () => {
    const t = owner()
    await store(t, 'a', 1)
    await store(t, 'b', 2)
    await t.mutation(api.mail.markThreadRead, { threadId: threadKey('a') })
    expect(await names(t, 'inbox', true)).toHaveLength(1)
    expect(await names(t, 'inbox', false)).toHaveLength(2)
    expect(await names(t, 'inbox')).toHaveLength(2)
  })
})

describe('mail:inboxUnread', () => {
  it('counts unread inbox messages and ignores other folders', async () => {
    const t = owner()
    await store(t, 'a', 1)
    await store(t, 'b', 2)
    await store(t, 'c', 3)
    expect(await t.query(api.mail.inboxUnread, {})).toEqual({ count: 3, capped: false })
    await t.mutation(api.mail.markThreadRead, { threadId: threadKey('a') })
    await t.mutation(api.mail.bulkThreads, {
      threadIds: [threadKey('b')],
      from: 'inbox',
      action: 'archive',
    })
    expect(await t.query(api.mail.inboxUnread, {})).toEqual({ count: 1, capped: false })
  })

  it('marks the count as capped at the scan limit', async () => {
    const t = owner()
    for (let i = 0; i < MAIL_LIMITS.unreadScan; i += 1) await store(t, `m${String(i)}`, i + 1)
    expect(await t.query(api.mail.inboxUnread, {})).toEqual({
      count: MAIL_LIMITS.unreadScan,
      capped: true,
    })
  })
})

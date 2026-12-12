import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { inbound, msgId, OWNER, svix, threadKey } from './mailFixtures'
import { MAIL_LIMITS } from './lib/mailLimits'
import schema from './schema'
import { nowMs } from './lib/time'
import { utcDayStart } from './rules/sendQuota'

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

describe('the allowed account check', () => {
  it('refuses a caller without a session', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.query(api.mail.listFolder, { folder: 'inbox', paginationOpts: OPTS }),
    ).rejects.toThrow('UNAUTHENTICATED')
    await expect(t.query(api.mail.getThread, { threadId: threadKey('a') })).rejects.toThrow(
      'UNAUTHENTICATED',
    )
  })

  it('refuses a session whose email is not the allowed account', async () => {
    const t = convexTest(schema, modules).withIdentity({
      subject: 's2',
      email: 'other@example.test',
    })
    await expect(
      t.query(api.mail.listFolder, { folder: 'inbox', paginationOpts: OPTS }),
    ).rejects.toThrow('FORBIDDEN')
  })

  it('refuses every session when ALLOWED_EMAIL is not set', async () => {
    vi.stubEnv('ALLOWED_EMAIL', '')
    await expect(
      owner().query(api.mail.listFolder, { folder: 'inbox', paginationOpts: OPTS }),
    ).rejects.toThrow('FORBIDDEN')
  })
})

describe('mail:listFolder', () => {
  it('lists a folder newest first, without bodies and bcc', async () => {
    const t = owner()
    await t.mutation(internal.ingest.storeMessage, inbound('old', { sortAt: 1 }))
    await t.mutation(internal.ingest.storeMessage, inbound('new', { sortAt: 3 }))
    await t.mutation(internal.ingest.storeMessage, inbound('mid', { sortAt: 2 }))
    await t.mutation(internal.ingest.storeMessage, inbound('out', { direction: 'outbound' }))
    const inbox = await t.query(api.mail.listFolder, { folder: 'inbox', paginationOpts: OPTS })
    expect(inbox.page.map((m) => m.messageId)).toEqual([msgId('new'), msgId('mid'), msgId('old')])
    expect(inbox.page[0]).not.toHaveProperty('bodyText')
    expect(inbox.page[0]).not.toHaveProperty('bcc')
    const sent = await t.query(api.mail.listFolder, { folder: 'sent', paginationOpts: OPTS })
    expect(sent.page.map((m) => m.messageId)).toEqual([msgId('out')])
  })

  it('caps the page size at the list limit', async () => {
    const t = owner()
    const total = MAIL_LIMITS.listPage + 5
    for (let i = 0; i < total; i++) {
      await t.mutation(internal.ingest.storeMessage, inbound(`m${i}`, { sortAt: i }))
    }
    const page = await t.query(api.mail.listFolder, {
      folder: 'inbox',
      paginationOpts: { numItems: 100000, cursor: null },
    })
    expect(page.page).toHaveLength(MAIL_LIMITS.listPage)
    expect(page.isDone).toBe(false)
  })
})

describe('mail:getThread', () => {
  it('returns the thread with its messages in time order and their attachments', async () => {
    const t = owner()
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('root', {
        sortAt: 10,
        attachments: [{ fileName: 'a.txt', contentType: 'text/plain', size: 1 }],
      }),
    )
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('r2', { inReplyTo: msgId('root'), sortAt: 30 }),
    )
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('r1', { inReplyTo: msgId('root'), sortAt: 20 }),
    )
    const view = await t.query(api.mail.getThread, { threadId: threadKey('root') })
    expect(view?.messages.map((m) => m.message.messageId)).toEqual([
      msgId('root'),
      msgId('r1'),
      msgId('r2'),
    ])
    expect(view?.messages[0]?.attachments).toHaveLength(1)
    expect(view?.thread.messageCount).toBe(3)
  })

  it('returns no storage URL for a body in a file', async () => {
    const t = owner()
    const [text, html] = await t.run(async (ctx) => [
      await ctx.storage.store(new Blob(['large text'], { type: 'text/plain' })),
      await ctx.storage.store(new Blob(['<p>large</p>'], { type: 'text/plain' })),
    ])
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('big', { bodyText: undefined, bodyTextFile: text, bodyHtmlFile: html }),
    )
    const view = await t.query(api.mail.getThread, { threadId: threadKey('big') })
    expect(JSON.stringify(view)).not.toMatch(/https?:/)
    expect(view?.messages[0]).toMatchObject({ bodyTextInFile: true, bodyHtmlInFile: true })
  })

  it('returns null for an unknown thread', async () => {
    expect(await owner().query(api.mail.getThread, { threadId: threadKey('none') })).toBeNull()
  })
})

describe('mail:health', () => {
  it('refuses a caller without a session', async () => {
    await expect(convexTest(schema, modules).query(api.mail.health, {})).rejects.toThrow(
      'UNAUTHENTICATED',
    )
  })

  it('reports the flags, the quota, failed webhooks and bad sends', async () => {
    vi.stubEnv('FLAG_SET_MAIL_SEND', 'true')
    vi.stubEnv('FLAG_KILL_MAIL_INGEST', '1')
    const t = owner()
    await t.mutation(internal.ingest.storeMessage, inbound('out', { direction: 'outbound' }))
    await t.run(async (ctx) => {
      const message = await ctx.db.query('messages').first()
      if (message) await ctx.db.patch(message._id, { deliveryStatus: 'bounced' })
      await ctx.db.insert('sendLimits', {
        bucket: 'send:day',
        count: 4,
        windowStart: utcDayStart(nowMs()),
      })
      await ctx.db.insert('webhookLog', {
        svixId: svix('msg_failed'),
        eventType: 'email.received',
        receivedAt: nowMs(),
        status: 'failed',
      })
    })
    expect(await t.query(api.mail.health, {})).toMatchObject({
      ingestOn: false,
      sendOn: true,
      failedWebhooks24h: 1,
      badSends: 1,
      sentToday: 4,
      sendsPerDay: MAIL_LIMITS.sendsPerDay,
    })
  })
})

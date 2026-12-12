import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { resendEmailIdOf, type ResendEmailId } from './lib/brand'
import { MAIL_LIMITS } from './lib/mailLimits'
import { RESEND_EMAILS_URL } from './lib/resendSend'
import { dayStartMs } from './lib/time'
import { inbound, msgId, OWNER, SENDER } from './mailFixtures'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const FROM = 'mail@example.test'

type Call = { url: string; init: RequestInit }

let calls: Call[] = []
let replies: (() => Response)[] = []

function resendReply(status: number, body: unknown) {
  return () => new Response(JSON.stringify(body), { status })
}

beforeEach(() => {
  calls = []
  replies = []
  vi.useFakeTimers()
  vi.stubEnv('ALLOWED_EMAIL', OWNER)
  vi.stubEnv('MAIL_FROM', FROM)
  vi.stubEnv('RESEND_API_KEY', crypto.randomUUID())
  vi.stubEnv('FLAG_SET_MAIL_SEND', 'true')
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (url !== RESEND_EMAILS_URL) throw new Error('unexpected-network-call', { cause: url })
    calls.push({ url, init })
    const next = replies.shift() ?? resendReply(200, { id: `em_${calls.length}` })
    return Promise.resolve(next())
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function rid(text: string): ResendEmailId {
  const id = resendEmailIdOf(text)
  if (id === null) throw new Error('bad-fixture')
  return id
}

function owner() {
  return convexTest(schema, modules).withIdentity({
    subject: 's1',
    email: OWNER,
    emailVerified: true,
  })
}

type Tester = ReturnType<typeof owner>

let keyCounter = 0

function draft(extra: Record<string, unknown> = {}) {
  keyCounter += 1
  return {
    sendKey: `key-${String(keyCounter).padStart(8, '0')}`,
    to: ['friend@example.test'],
    cc: [],
    bcc: [],
    subject: 'Hello',
    bodyText: 'Hi there',
    attachments: [],
    ...extra,
  }
}

async function drain(t: Tester) {
  await t.finishAllScheduledFunctions(() => {
    vi.runAllTimers()
  })
}

function sentBody(index = 0): Record<string, unknown> {
  const raw = calls[index]?.init.body
  const body: unknown = JSON.parse(typeof raw === 'string' ? raw : 'null')
  if (typeof body !== 'object' || body === null) throw new Error('no body')
  return Object.fromEntries(Object.entries(body))
}

function headerOf(index: number, name: string): unknown {
  const headers = calls[index]?.init.headers
  if (headers === undefined || headers instanceof Headers || Array.isArray(headers))
    return undefined
  return Object.fromEntries(Object.entries(headers))[name]
}

async function messageOf(t: Tester, id: Id<'messages'>) {
  return t.run((ctx) => ctx.db.get(id))
}

describe('only the allowed account can send', () => {
  it.each([
    ['no session', () => convexTest(schema, modules), 'UNAUTHENTICATED'],
    [
      'another account',
      () =>
        convexTest(schema, modules).withIdentity({
          subject: 's2',
          email: 'other@example.test',
          emailVerified: true,
        }),
      'FORBIDDEN',
    ],
    [
      'an unverified address',
      () =>
        convexTest(schema, modules).withIdentity({
          subject: 's3',
          email: OWNER,
          emailVerified: false,
        }),
      'FORBIDDEN',
    ],
  ])('refuses %s and calls no network', async (_name, make, code) => {
    const t = make()
    await expect(t.mutation(api.compose.send, draft())).rejects.toThrow(code)
    await expect(t.mutation(api.compose.generateUploadUrl, {})).rejects.toThrow(code)
    await expect(
      t.query(api.compose.sendStatus, { messageDocId: await anyMessage(t) }),
    ).rejects.toThrow(code)
    expect(calls).toEqual([])
  })
})

async function anyMessage(t: Pick<Tester, 'mutation'>): Promise<Id<'messages'>> {
  const stored = await t.mutation(internal.ingest.storeMessage, inbound('any'))
  return stored.messageDocId
}

describe('compose:send', () => {
  it('stores a queued message, then sends it once with the Idempotency-Key', async () => {
    const t = owner()
    const { messageDocId, replayed } = await t.mutation(api.compose.send, draft())
    expect(replayed).toBe(false)
    expect(await t.query(api.compose.sendStatus, { messageDocId })).toMatchObject({
      deliveryStatus: 'queued',
    })
    await drain(t)
    expect(calls).toHaveLength(1)
    expect(headerOf(0, 'Idempotency-Key')).toBe(`send/${messageDocId}`)
    const body = sentBody()
    expect(body).toMatchObject({
      from: FROM,
      to: ['friend@example.test'],
      subject: 'Hello',
      text: 'Hi there',
      tags: [{ name: 'message', value: messageDocId }],
    })
    const message = await messageOf(t, messageDocId)
    expect(message).toMatchObject({
      direction: 'outbound',
      folder: 'sent',
      deliveryStatus: 'sent',
      resendEmailId: rid('em_1'),
    })
    expect(message?.messageId.endsWith('@example.test')).toBe(true)
    expect(body['headers']).toEqual({ 'Message-ID': `<${message?.messageId}>` })
  })

  it('takes the sender from MAIL_FROM, never from the caller', async () => {
    const t = owner()
    await t.mutation(api.compose.send, draft({ to: ['a@example.test'] }))
    await drain(t)
    expect(sentBody()['from']).toBe(FROM)
  })

  it('returns the first message for a repeated send key and sends once', async () => {
    const t = owner()
    const first = draft()
    const a = await t.mutation(api.compose.send, first)
    const b = await t.mutation(api.compose.send, { ...first, subject: 'changed' })
    expect(b).toEqual({ messageDocId: a.messageDocId, replayed: true })
    await drain(t)
    expect(calls).toHaveLength(1)
  })

  it('dedupes recipients across fields', async () => {
    const t = owner()
    const { messageDocId } = await t.mutation(
      api.compose.send,
      draft({
        to: ['A@example.test', 'a@example.test'],
        cc: ['a@example.test', 'b@example.test'],
        bcc: ['b@example.test', 'c@example.test'],
      }),
    )
    expect(await messageOf(t, messageDocId)).toMatchObject({
      to: ['a@example.test'],
      cc: ['b@example.test'],
      bcc: ['c@example.test'],
    })
  })

  it.each([
    [{ to: [], cc: [], bcc: [] }, 'NO_RECIPIENTS'],
    [{ to: ['bad'] }, 'INVALID_ADDRESS'],
    [{ cc: Array.from({ length: 51 }, (_, i) => `r${i}@example.test`) }, 'TOO_MANY_RECIPIENTS'],
    [{ subject: 'x'.repeat(MAIL_LIMITS.subjectChars + 1) }, 'SUBJECT_TOO_LONG'],
    [{ bodyText: 'x'.repeat(MAIL_LIMITS.outgoingBodyBytes + 1) }, 'BODY_TOO_BIG'],
    [{ sendKey: 'no' }, 'BAD_SEND_KEY'],
  ])('refuses %o with %s and stores nothing', async (extra, code) => {
    const t = owner()
    await expect(t.mutation(api.compose.send, draft(extra))).rejects.toThrow(code)
    expect(await t.run((ctx) => ctx.db.query('messages').collect())).toEqual([])
    expect(await t.run((ctx) => ctx.db.query('sendLimits').collect())).toEqual([])
  })

  it('refuses every send while the flag is off', async () => {
    vi.stubEnv('FLAG_SET_MAIL_SEND', '')
    const t = owner()
    await expect(t.mutation(api.compose.send, draft())).rejects.toThrow('SEND_OFF')
    vi.stubEnv('FLAG_SET_MAIL_SEND', 'true')
    vi.stubEnv('FLAG_KILL_MAIL_SEND', '1')
    await expect(t.mutation(api.compose.send, draft())).rejects.toThrow('SEND_OFF')
    expect(calls).toEqual([])
  })

  it('refuses to send without MAIL_FROM', async () => {
    vi.stubEnv('MAIL_FROM', '')
    await expect(owner().mutation(api.compose.send, draft())).rejects.toThrow('SEND_NOT_CONFIGURED')
  })
})

describe('send limits', () => {
  it('refuses the 11th send in one minute', async () => {
    const t = owner()
    for (let i = 0; i < MAIL_LIMITS.sendsPerMinute; i++) {
      await t.mutation(api.compose.send, draft())
    }
    await expect(t.mutation(api.compose.send, draft())).rejects.toThrow('RATE_LIMIT')
  })

  it('refuses the 101st send on one UTC day', async () => {
    vi.setSystemTime(dayStartMs('2026-12-11') ?? 0)
    const t = owner()
    for (let i = 0; i < MAIL_LIMITS.sendsPerDay; i++) {
      if (i > 0 && i % MAIL_LIMITS.sendsPerMinute === 0) vi.advanceTimersByTime(61_000)
      await t.mutation(api.compose.send, draft())
    }
    vi.advanceTimersByTime(61_000)
    await expect(t.mutation(api.compose.send, draft())).rejects.toThrow('DAILY_CAP')
    vi.setSystemTime((dayStartMs('2026-12-12') ?? 0) + 1000)
    await expect(t.mutation(api.compose.send, draft())).resolves.toMatchObject({
      replayed: false,
    })
  })

  it('does not count a replayed send key', async () => {
    const t = owner()
    const first = draft()
    for (let i = 0; i < MAIL_LIMITS.sendsPerMinute + 2; i++) {
      await t.mutation(api.compose.send, first)
    }
    const rows = await t.run((ctx) => ctx.db.query('sendLimits').collect())
    expect(rows.map((row) => row.count)).toEqual([1, 1])
  })

  it('limits upload URLs to 30 each minute', async () => {
    const t = owner()
    for (let i = 0; i < MAIL_LIMITS.uploadsPerMinute; i++) {
      await t.mutation(api.compose.generateUploadUrl, {})
    }
    await expect(t.mutation(api.compose.generateUploadUrl, {})).rejects.toThrow('RATE_LIMIT')
  })
})

describe('reply and reply all', () => {
  async function received(t: Tester) {
    const stored = await t.mutation(
      internal.ingest.storeMessage,
      inbound('parent', {
        to: [OWNER, 'bob@example.test', FROM],
        cc: ['carol@example.test', OWNER],
        subject: 'Plans',
        references: [msgId('root')],
      }),
    )
    return stored.messageDocId
  }

  it('builds a reply draft to the sender with Re: and threading', async () => {
    const t = owner()
    const messageDocId = await received(t)
    expect(await t.query(api.compose.replyDraft, { messageDocId, mode: 'reply' })).toEqual({
      recipients: { to: [SENDER], cc: [], bcc: [] },
      subject: 'Re: Plans',
      inReplyTo: msgId('parent'),
      references: [msgId('root'), msgId('parent')],
    })
  })

  it('builds a reply all draft without the own addresses', async () => {
    const t = owner()
    const messageDocId = await received(t)
    const result = await t.query(api.compose.replyDraft, { messageDocId, mode: 'replyAll' })
    expect(result?.recipients).toEqual({
      to: [SENDER, 'bob@example.test'],
      cc: ['carol@example.test'],
      bcc: [],
    })
  })

  it('sends a reply with In-Reply-To and References in the same thread', async () => {
    const t = owner()
    const parentId = await received(t)
    const { messageDocId } = await t.mutation(
      api.compose.send,
      draft({ to: [SENDER], subject: 'Re: Plans', replyTo: parentId }),
    )
    await drain(t)
    expect(sentBody()['headers']).toMatchObject({
      'In-Reply-To': `<${msgId('parent')}>`,
      References: `<${msgId('root')}> <${msgId('parent')}>`,
    })
    const [parent, reply] = [await messageOf(t, parentId), await messageOf(t, messageDocId)]
    expect(reply?.threadId).toBe(parent?.threadId)
    expect(reply?.inReplyTo).toBe(msgId('parent'))
    const thread = await t.run((ctx) => ctx.db.query('threads').collect())
    expect(thread).toHaveLength(1)
    expect(thread[0]?.messageCount).toBe(2)
  })

  it('refuses a reply to a message that does not exist', async () => {
    const t = owner()
    const id = await received(t)
    await t.run((ctx) => ctx.db.delete(id))
    await expect(t.mutation(api.compose.send, draft({ replyTo: id }))).rejects.toThrow(
      'PARENT_NOT_FOUND',
    )
    expect(await t.query(api.compose.replyDraft, { messageDocId: id, mode: 'reply' })).toBeNull()
  })
})

describe('attachments', () => {
  async function upload(t: Tester, bytes: number, type = 'text/plain') {
    return t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes).fill(65)], { type })))
  }

  it('sends octet-stream when the stored type does not match the extension', async () => {
    const t = owner()
    const storageId = await upload(t, 5, 'text/html')
    await t.mutation(api.compose.send, draft({ attachments: [{ storageId, fileName: 'a.png' }] }))
    await drain(t)
    expect(sentBody()['attachments']).toEqual([
      { filename: 'a.png', content: 'QUFBQUE=', content_type: 'application/octet-stream' },
    ])
  })

  it('sends stored files as Base64 with the stored content type', async () => {
    const t = owner()
    const storageId = await upload(t, 5)
    const { messageDocId } = await t.mutation(
      api.compose.send,
      draft({ attachments: [{ storageId, fileName: '../notes.txt' }] }),
    )
    await drain(t)
    expect(sentBody()['attachments']).toEqual([
      { filename: '.._notes.txt', content: 'QUFBQUE=', content_type: 'text/plain' },
    ])
    const rows = await t.run((ctx) =>
      ctx.db
        .query('attachments')
        .withIndex('by_message', (q) => q.eq('messageDocId', messageDocId))
        .collect(),
    )
    expect(rows).toMatchObject([{ size: 5, status: 'stored', storageId }])
    expect((await messageOf(t, messageDocId))?.attachmentCount).toBe(1)
  })

  it('refuses files over 20 MiB in total, measured from storage', async () => {
    const t = owner()
    const half = MAIL_LIMITS.outgoingAttachmentBytes / 2
    const a = await upload(t, half)
    const b = await upload(t, half + 1)
    await expect(
      t.mutation(
        api.compose.send,
        draft({
          attachments: [
            { storageId: a, fileName: 'a.bin' },
            { storageId: b, fileName: 'b.bin' },
          ],
        }),
      ),
    ).rejects.toThrow('ATTACHMENTS_TOO_BIG')
  })

  it('refuses more than 20 files', async () => {
    const t = owner()
    const id = await upload(t, 1)
    const files = Array.from({ length: 21 }, (_, i) => ({ storageId: id, fileName: `${i}.txt` }))
    await expect(t.mutation(api.compose.send, draft({ attachments: files }))).rejects.toThrow(
      'TOO_MANY_ATTACHMENTS',
    )
  })

  it('refuses a file that is not in storage', async () => {
    const t = owner()
    const id = await upload(t, 1)
    await t.run((ctx) => ctx.storage.delete(id))
    await expect(
      t.mutation(api.compose.send, draft({ attachments: [{ storageId: id, fileName: 'x' }] })),
    ).rejects.toThrow('ATTACHMENT_MISSING')
  })
})

describe('delivery:deliver', () => {
  it('retries a server error with the same key, then records the result', async () => {
    replies = [resendReply(500, {}), resendReply(409, { name: 'concurrent_idempotent_requests' })]
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    expect(calls).toHaveLength(3)
    expect(new Set(calls.map((_, i) => headerOf(i, 'Idempotency-Key')))).toEqual(
      new Set([`send/${messageDocId}`]),
    )
    expect((await messageOf(t, messageDocId))?.deliveryStatus).toBe('sent')
  })

  it('stops after the attempt limit and marks the message failed', async () => {
    replies = Array.from({ length: MAIL_LIMITS.sendAttempts + 2 }, () => resendReply(503, {}))
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    expect(calls).toHaveLength(MAIL_LIMITS.sendAttempts)
    expect(await t.query(api.compose.sendStatus, { messageDocId })).toMatchObject({
      deliveryStatus: 'failed',
      deliveryError: 'RESEND_HTTP_503',
    })
  })

  it('marks a refused request failed without a retry', async () => {
    replies = [resendReply(422, { name: 'validation_error' })]
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    expect(calls).toHaveLength(1)
    expect((await messageOf(t, messageDocId))?.deliveryError).toBe('RESEND_HTTP_422')
  })

  it('sends nothing when the kill switch turns on after the send', async () => {
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    vi.stubEnv('FLAG_KILL_MAIL_SEND', '1')
    await drain(t)
    expect(calls).toEqual([])
    expect((await messageOf(t, messageDocId))?.deliveryError).toBe('SEND_OFF')
  })

  it('does not send a message twice when the action runs again', async () => {
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    await t.action(internal.delivery.deliver, { messageDocId, attempt: 0 })
    expect(calls).toHaveLength(1)
  })

  it('marks the message failed without an API key', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    expect(calls).toEqual([])
    expect((await messageOf(t, messageDocId))?.deliveryError).toBe('NO_API_KEY')
  })
})

describe('delivery:applyDeliveryEvent', () => {
  async function sent(t: Tester) {
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await drain(t)
    return messageDocId
  }

  it('moves the status forward and never back', async () => {
    const t = owner()
    const id = await sent(t)
    const event = (eventType: string) =>
      t.mutation(internal.delivery.applyDeliveryEvent, { eventType, resendEmailId: rid('em_1') })
    await expect(event('email.delivered')).resolves.toEqual({ matched: true, changed: true })
    await expect(event('email.sent')).resolves.toEqual({ matched: true, changed: false })
    expect(await t.query(api.compose.sendStatus, { messageDocId: id })).toMatchObject({
      deliveryStatus: 'delivered',
    })
    await event('email.bounced')
    expect((await messageOf(t, id))?.deliveryStatus).toBe('bounced')
  })

  it('finds the message by its tag when the send result was lost', async () => {
    const t = owner()
    const { messageDocId } = await t.mutation(api.compose.send, draft())
    await t.mutation(internal.delivery.applyDeliveryEvent, {
      eventType: 'email.delivered',
      resendEmailId: rid('em_lost'),
      messageTag: messageDocId,
      providerMessageId: msgId('provider'),
    })
    expect(await messageOf(t, messageDocId)).toMatchObject({
      deliveryStatus: 'delivered',
      resendEmailId: rid('em_lost'),
      messageId: msgId('provider'),
    })
  })

  it('ignores an unknown message, a bad tag, an inbound message and an unknown type', async () => {
    const t = owner()
    const inboundId = await anyMessage(t)
    await expect(
      t.mutation(internal.delivery.applyDeliveryEvent, {
        eventType: 'email.delivered',
        resendEmailId: rid('em_none'),
        messageTag: 'not-an-id',
      }),
    ).resolves.toEqual({ matched: false, changed: false })
    await expect(
      t.mutation(internal.delivery.applyDeliveryEvent, {
        eventType: 'email.delivered',
        resendEmailId: rid('em_none'),
        messageTag: inboundId,
      }),
    ).resolves.toEqual({ matched: true, changed: false })
    const id = await sent(t)
    await expect(
      t.mutation(internal.delivery.applyDeliveryEvent, {
        eventType: 'email.delivery_delayed',
        resendEmailId: rid('em_1'),
      }),
    ).resolves.toEqual({ matched: true, changed: false })
    expect((await messageOf(t, id))?.deliveryStatus).toBe('sent')
  })
})

describe('wide events', () => {
  it('log no address, subject or body for a send', async () => {
    const lines: string[] = []
    vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
      lines.push(String(line))
    })
    const t = owner()
    await t.mutation(
      api.compose.send,
      draft({ to: ['secret-person@example.test'], subject: 'Private plan', bodyText: 'Hidden' }),
    )
    await drain(t)
    const events = lines.filter((line) => line.includes('"wide_event":1'))
    expect(events.some((line) => line.includes('compose:send'))).toBe(true)
    expect(events.some((line) => line.includes('delivery:deliver'))).toBe(true)
    for (const line of events) {
      expect(line).not.toContain('@')
      expect(line).not.toContain('Private plan')
      expect(line).not.toContain('Hidden')
    }
  })
})

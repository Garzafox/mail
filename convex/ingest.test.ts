import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { internal } from './_generated/api'
import { inbound, msgId, svix } from './mailFixtures'
import { resendEmailIdOf } from './lib/brand'
import { MAIL_LIMITS } from './lib/mailLimits'
import { MINUTE_MS, nowMs } from './lib/time'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')

function requireFirst<T>(list: readonly T[]): T {
  const [first] = list
  if (first === undefined) throw new Error('empty list')
  return first
}

describe('ingest:storeMessage', () => {
  it('inserts a message, its thread and its attachment rows', async () => {
    const t = convexTest(schema, modules)
    const result = await t.mutation(
      internal.ingest.storeMessage,
      inbound('a', {
        attachments: [{ fileName: 'a.pdf', contentType: 'application/pdf', size: 10 }],
      }),
    )
    expect(result.created).toBe(true)
    expect(result.attachmentIds).toHaveLength(1)
    const rows = await t.run(async (ctx) => ({
      message: await ctx.db.get(result.messageDocId),
      threads: await ctx.db.query('threads').collect(),
      attachment: await ctx.db.get(requireFirst(result.attachmentIds)),
    }))
    expect(rows.message).toMatchObject({
      folder: 'inbox',
      isRead: false,
      attachmentCount: 1,
      snippet: 'Body a',
      threadId: msgId('a'),
    })
    expect(rows.threads).toHaveLength(1)
    expect(rows.threads[0]).toMatchObject({ messageCount: 1, unreadCount: 1, subject: 'Subject a' })
    expect(rows.attachment).toMatchObject({ status: 'pending', messageDocId: result.messageDocId })
  })

  it('groups a reply by In-Reply-To into the thread of its parent', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.ingest.storeMessage, inbound('root'))
    const reply = await t.mutation(
      internal.ingest.storeMessage,
      inbound('r1', { inReplyTo: msgId('root'), sortAt: 2000, subject: 'Re: Subject root' }),
    )
    const threads = await t.run((ctx) => ctx.db.query('threads').collect())
    expect(threads).toHaveLength(1)
    expect(threads[0]).toMatchObject({ messageCount: 2, unreadCount: 2, lastMessageAt: 2000 })
    const message = await t.run((ctx) => ctx.db.get(reply.messageDocId))
    expect(message?.threadId).toBe(msgId('root'))
  })

  it('groups by References when In-Reply-To is missing, newest reference first', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.ingest.storeMessage, inbound('root'))
    await t.mutation(
      internal.ingest.storeMessage,
      inbound('r1', { references: [msgId('root')], sortAt: 1500 }),
    )
    const deep = await t.mutation(
      internal.ingest.storeMessage,
      inbound('r2', { references: [msgId('root'), msgId('r1'), msgId('gone')], sortAt: 1600 }),
    )
    const message = await t.run((ctx) => ctx.db.get(deep.messageDocId))
    expect(message?.threadId).toBe(msgId('root'))
    expect(await t.run((ctx) => ctx.db.query('threads').collect())).toHaveLength(1)
  })

  it('starts a new thread when no parent is known', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.ingest.storeMessage, inbound('a'))
    await t.mutation(internal.ingest.storeMessage, inbound('b', { inReplyTo: msgId('unknown') }))
    expect(await t.run((ctx) => ctx.db.query('threads').collect())).toHaveLength(2)
  })

  it('does nothing twice for the same Message-ID', async () => {
    const t = convexTest(schema, modules)
    const first = await t.mutation(internal.ingest.storeMessage, inbound('a'))
    const second = await t.mutation(internal.ingest.storeMessage, inbound('a'))
    expect(second).toEqual({ messageDocId: first.messageDocId, created: false, attachmentIds: [] })
    expect(await t.run((ctx) => ctx.db.query('messages').collect())).toHaveLength(1)
    const [thread] = await t.run((ctx) => ctx.db.query('threads').collect())
    expect(thread?.messageCount).toBe(1)
  })

  it('files an outbound message in sent and marks it read', async () => {
    const t = convexTest(schema, modules)
    const sent = await t.mutation(
      internal.ingest.storeMessage,
      inbound('out', { direction: 'outbound' }),
    )
    const message = await t.run((ctx) => ctx.db.get(sent.messageDocId))
    expect(message).toMatchObject({ folder: 'sent', isRead: true })
    const [thread] = await t.run((ctx) => ctx.db.query('threads').collect())
    expect(thread?.unreadCount).toBe(0)
  })

  it('refuses a message over a limit and stores nothing', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(
        internal.ingest.storeMessage,
        inbound('a', { subject: 'x'.repeat(MAIL_LIMITS.subjectChars + 1) }),
      ),
    ).rejects.toThrow('SUBJECT_TOO_LONG')
    const too = Array.from({ length: MAIL_LIMITS.recipientsPerField + 1 }, () => inbound('a').from)
    await expect(
      t.mutation(internal.ingest.storeMessage, inbound('b', { to: too })),
    ).rejects.toThrow('TOO_MANY_RECIPIENTS')
    const attachments = Array.from({ length: MAIL_LIMITS.attachmentsPerMessage + 1 }, (_, i) => ({
      fileName: `f${i}`,
      contentType: 'text/plain',
      size: 1,
    }))
    await expect(
      t.mutation(internal.ingest.storeMessage, inbound('c', { attachments })),
    ).rejects.toThrow('TOO_MANY_ATTACHMENTS')
    expect(await t.run((ctx) => ctx.db.query('messages').collect())).toHaveLength(0)
  })

  it('refuses an attachment over the size limit', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(
        internal.ingest.storeMessage,
        inbound('a', {
          attachments: [
            { fileName: 'big', contentType: 'text/plain', size: MAIL_LIMITS.attachmentBytes + 1 },
          ],
        }),
      ),
    ).rejects.toThrow('ATTACHMENT_TOO_BIG')
  })

  it('records the result of an attachment copy', async () => {
    const t = convexTest(schema, modules)
    const stored = await t.mutation(
      internal.ingest.storeMessage,
      inbound('a', {
        attachments: [
          { fileName: 'a', contentType: 'text/plain', size: 1 },
          { fileName: 'b', contentType: 'text/plain', size: 1 },
        ],
      }),
    )
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(['x'])))
    const [first, second] = stored.attachmentIds
    if (first === undefined || second === undefined) throw new Error('two attachments expected')
    await t.mutation(internal.ingest.setAttachmentStored, { id: first, storageId })
    await t.mutation(internal.ingest.setAttachmentStored, { id: second })
    const rows = await t.run((ctx) => ctx.db.query('attachments').collect())
    expect(rows.map((r) => r.status).sort()).toEqual(['failed', 'stored'])
    expect(rows.find((r) => r.status === 'stored')?.storageId).toBe(storageId)
  })
})

describe('ingest webhook log', () => {
  it('claims a svix-id once and refuses a duplicate', async () => {
    const t = convexTest(schema, modules)
    const first = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('msg_1'),
      eventType: 'email.received',
    })
    const second = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('msg_1'),
      eventType: 'email.received',
    })
    expect(first.claimed).toBe(true)
    expect(second).toEqual({ claimed: false, reason: 'duplicate' })
    expect(await t.run((ctx) => ctx.db.query('webhookLog').collect())).toHaveLength(1)
  })

  it('keeps two different svix-ids apart', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.ingest.claimWebhookEvent, { svixId: svix('a'), eventType: 'x' })
    const other = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('b'),
      eventType: 'x',
    })
    expect(other.claimed).toBe(true)
  })

  it('marks an event processed with its message, or failed with a code', async () => {
    const t = convexTest(schema, modules)
    const stored = await t.mutation(internal.ingest.storeMessage, inbound('a'))
    const ok = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('ok'),
      eventType: 'email.received',
    })
    const bad = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('bad'),
      eventType: 'email.received',
    })
    if (!ok.claimed || !bad.claimed) throw new Error('claim failed')
    await t.mutation(internal.ingest.finishWebhookEvent, {
      id: ok.id,
      messageDocId: stored.messageDocId,
    })
    await t.mutation(internal.ingest.finishWebhookEvent, { id: bad.id, errorCode: 'FETCH_FAILED' })
    const rows = await t.run(async (ctx) => [await ctx.db.get(ok.id), await ctx.db.get(bad.id)])
    expect(rows[0]).toMatchObject({ status: 'processed', messageDocId: stored.messageDocId })
    expect(rows[1]).toMatchObject({ status: 'failed', errorCode: 'FETCH_FAILED' })
  })

  it('refuses an event type or an error code over the limit', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(internal.ingest.claimWebhookEvent, {
        svixId: svix('a'),
        eventType: 'x'.repeat(MAIL_LIMITS.eventTypeChars + 1),
      }),
    ).rejects.toThrow('EVENT_TYPE_TOO_LONG')
    const claim = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('b'),
      eventType: 'x',
    })
    if (!claim.claimed) throw new Error('claim failed')
    await expect(
      t.mutation(internal.ingest.finishWebhookEvent, {
        id: claim.id,
        errorCode: 'x'.repeat(MAIL_LIMITS.errorCodeChars + 1),
      }),
    ).rejects.toThrow('ERROR_CODE_TOO_LONG')
  })

  it('prunes rows older than the retention time, at most one batch', async () => {
    const t = convexTest(schema, modules)
    await t.run(async (ctx) => {
      await ctx.db.insert('webhookLog', {
        svixId: svix('old'),
        eventType: 'x',
        receivedAt: 1,
        status: 'processed',
      })
    })
    await t.mutation(internal.ingest.claimWebhookEvent, { svixId: svix('new'), eventType: 'x' })
    expect(await t.mutation(internal.ingest.pruneOldWebhookLog, {})).toBe(1)
    const left = await t.run((ctx) => ctx.db.query('webhookLog').collect())
    expect(left.map((r) => r.svixId)).toEqual(['new'])
  })
})

describe('ingest webhook rate limit', () => {
  async function fillLog(t: ReturnType<typeof convexTest>, count: number, receivedAt: number) {
    await t.run(async (ctx) => {
      for (let index = 0; index < count; index += 1) {
        await ctx.db.insert('webhookLog', {
          svixId: svix(`old_${receivedAt}_${index}`),
          eventType: 'email.received',
          receivedAt,
          status: 'processed',
        })
      }
    })
  }

  it('refuses a claim when the last minute holds the limit', async () => {
    const t = convexTest(schema, modules)
    await fillLog(t, MAIL_LIMITS.webhookClaimsPerMinute, nowMs())
    const claim = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('msg_new'),
      eventType: 'email.received',
    })
    expect(claim).toEqual({ claimed: false, reason: 'rate_limited' })
  })

  it('counts only the last minute', async () => {
    const t = convexTest(schema, modules)
    await fillLog(t, MAIL_LIMITS.webhookClaimsPerMinute, nowMs() - 2 * MINUTE_MS)
    await fillLog(t, MAIL_LIMITS.webhookClaimsPerMinute - 1, nowMs())
    const claim = await t.mutation(internal.ingest.claimWebhookEvent, {
      svixId: svix('msg_new'),
      eventType: 'email.received',
    })
    expect(claim.claimed).toBe(true)
  })
})

describe('ingest reads for the copy and reconcile jobs', () => {
  it('lists only pending attachments of a message', async () => {
    const t = convexTest(schema, modules)
    const stored = await t.mutation(
      internal.ingest.storeMessage,
      inbound('a', {
        attachments: [
          { fileName: 'a', contentType: 'text/plain', size: 1, resendAttachmentId: 'att_a' },
          { fileName: 'b', contentType: 'text/plain', size: 1 },
        ],
      }),
    )
    const [first] = stored.attachmentIds
    if (first === undefined) throw new Error('attachment expected')
    await t.mutation(internal.ingest.setAttachmentStored, { id: first })
    const pending = await t.query(internal.ingest.pendingAttachments, {
      messageDocId: stored.messageDocId,
    })
    expect(pending).toHaveLength(1)
    expect(pending[0]?.resendAttachmentId).toBeUndefined()
  })

  it('returns the Resend ids that no message has', async () => {
    const t = convexTest(schema, modules)
    const known = resendEmailIdOf('em_known')
    const other = resendEmailIdOf('em_other')
    if (known === null || other === null) throw new Error('bad id')
    await t.mutation(internal.ingest.storeMessage, inbound('a', { resendEmailId: known }))
    expect(await t.query(internal.ingest.unknownEmailIds, { ids: [known, other] })).toEqual([other])
  })
})

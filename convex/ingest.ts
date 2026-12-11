import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation, type MutationCtx } from './_generated/server'
import {
  vEmail,
  vMessageId,
  vResendEmailId,
  vSvixId,
  type MessageId,
  type ThreadId,
} from './lib/brand'
import { DAY_MS, nowMs } from './lib/time'
import { MAIL_LIMITS } from './lib/mailLimits'
import { snippetOf } from './rules/mailBodies'
import { lookupOrder, newThreadId, normalizeSubject } from './rules/threading'
import { vDirection } from './schema'
import { insertAttachment, recordAttachmentResult } from './writes/attachments'
import { insertMessage } from './writes/messages'
import { touchThread } from './writes/threads'
import { claimWebhook, finishWebhook, pruneWebhookLog } from './writes/webhookLog'

const PRUNE_BATCH = 100

const vAttachmentInput = v.object({
  fileName: v.string(),
  contentType: v.string(),
  size: v.number(),
  contentId: v.optional(v.string()),
  resendAttachmentId: v.optional(v.string()),
})

async function findMessageDoc(ctx: MutationCtx, messageId: MessageId) {
  return ctx.db
    .query('messages')
    .withIndex('by_message_id', (q) => q.eq('messageId', messageId))
    .first()
}

async function resolveThread(
  ctx: MutationCtx,
  messageId: MessageId,
  inReplyTo: MessageId | undefined,
  references: readonly MessageId[],
): Promise<ThreadId> {
  for (const candidate of lookupOrder(inReplyTo, references)) {
    const parent = await findMessageDoc(ctx, candidate)
    if (parent !== null) return parent.threadId
  }
  return newThreadId(messageId)
}

export const claimWebhookEvent = internalMutation({
  args: { svixId: vSvixId, eventType: v.string(), resendEmailId: v.optional(vResendEmailId) },
  returns: v.union(
    v.object({ claimed: v.literal(true), id: v.id('webhookLog') }),
    v.object({ claimed: v.literal(false) }),
  ),
  handler: (ctx, args) => claimWebhook(ctx, { ...args, receivedAt: nowMs() }),
})

export const finishWebhookEvent = internalMutation({
  args: {
    id: v.id('webhookLog'),
    messageDocId: v.optional(v.id('messages')),
    errorCode: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await finishWebhook(
      ctx,
      args.id,
      args.errorCode === undefined
        ? { status: 'processed', messageDocId: args.messageDocId }
        : { status: 'failed', errorCode: args.errorCode },
    )
    return null
  },
})

export const storeMessage = internalMutation({
  args: {
    messageId: vMessageId,
    direction: vDirection,
    inReplyTo: v.optional(vMessageId),
    references: v.array(vMessageId),
    from: vEmail,
    fromName: v.optional(v.string()),
    to: v.array(vEmail),
    cc: v.array(vEmail),
    bcc: v.array(vEmail),
    subject: v.string(),
    bodyText: v.optional(v.string()),
    bodyHtml: v.optional(v.string()),
    bodyTextFile: v.optional(v.id('_storage')),
    bodyHtmlFile: v.optional(v.id('_storage')),
    sortAt: v.number(),
    resendEmailId: v.optional(vResendEmailId),
    attachments: v.array(vAttachmentInput),
  },
  returns: v.object({
    messageDocId: v.id('messages'),
    created: v.boolean(),
    attachmentIds: v.array(v.id('attachments')),
  }),
  handler: async (ctx, args) => {
    const known = await findMessageDoc(ctx, args.messageId)
    if (known !== null) return { messageDocId: known._id, created: false, attachmentIds: [] }
    const inbound = args.direction === 'inbound'
    const { attachments, ...fields } = args
    const threadId = await resolveThread(ctx, args.messageId, args.inReplyTo, args.references)
    const messageDocId = await insertMessage(ctx, {
      ...fields,
      threadId,
      folder: inbound ? 'inbox' : 'sent',
      snippet: snippetOf(args.bodyText),
      isRead: !inbound,
      attachmentCount: attachments.length,
    })
    await touchThread(ctx, {
      threadId,
      subject: normalizeSubject(args.subject).slice(0, MAIL_LIMITS.subjectChars),
      sortAt: args.sortAt,
      isRead: !inbound,
    })
    const attachmentIds: Id<'attachments'>[] = []
    for (const attachment of attachments) {
      attachmentIds.push(
        await insertAttachment(ctx, { ...attachment, messageDocId, status: 'pending' }),
      )
    }
    return { messageDocId, created: true, attachmentIds }
  },
})

export const setAttachmentStored = internalMutation({
  args: { id: v.id('attachments'), storageId: v.optional(v.id('_storage')) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await recordAttachmentResult(
      ctx,
      args.id,
      args.storageId === undefined
        ? { status: 'failed' }
        : { status: 'stored', storageId: args.storageId },
    )
    return null
  },
})

export const pruneOldWebhookLog = internalMutation({
  args: {},
  returns: v.number(),
  handler: (ctx) =>
    pruneWebhookLog(ctx, nowMs() - MAIL_LIMITS.webhookLogRetentionDays * DAY_MS, PRUNE_BATCH),
})

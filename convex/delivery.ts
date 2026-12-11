import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import {
  internalAction,
  internalMutation,
  type ActionCtx,
  type MutationCtx,
} from './_generated/server'
import { vMessageId, vResendEmailId, type ResendEmailId } from './lib/brand'
import { convexEnv, type ConvexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { MAIL_LIMITS } from './lib/mailLimits'
import {
  bytesToBase64,
  postEmail,
  type OutgoingAttachment,
  type SendRequest,
  type SendResult,
} from './lib/resendSend'
import { withWideEvent, type EventBuilder } from './lib/wideEvent'
import { deliveryStatusOfEvent, nextDeliveryStatus } from './rules/delivery'
import { patchDelivery } from './writes/messages'

export const MESSAGE_TAG = 'message'

export function idempotencyKeyOf(messageDocId: Id<'messages'>): string {
  return `send/${messageDocId}`
}

function safeEnv(): ConvexEnv | null {
  try {
    return convexEnv()
  } catch {
    return null
  }
}

const vSendOutcome = v.union(
  v.object({ kind: v.literal('sent'), resendEmailId: vResendEmailId }),
  v.object({ kind: v.literal('failed'), code: v.string() }),
)

export const recordSendResult = internalMutation({
  args: { messageDocId: v.id('messages'), outcome: vSendOutcome },
  returns: v.null(),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageDocId)
    if (message === null) return null
    if (args.outcome.kind === 'sent') {
      await patchDelivery(ctx, message._id, {
        resendEmailId: args.outcome.resendEmailId,
        deliveryStatus: nextDeliveryStatus(message.deliveryStatus, 'sent'),
      })
    } else if (message.deliveryStatus === 'queued') {
      await patchDelivery(ctx, message._id, {
        deliveryStatus: 'failed',
        deliveryError: args.outcome.code.slice(0, MAIL_LIMITS.errorCodeChars),
      })
    }
    return null
  },
})

type Outgoing = { message: Doc<'messages'>; attachments: Doc<'attachments'>[] }

async function attachmentsOf(
  ctx: ActionCtx,
  rows: readonly Doc<'attachments'>[],
): Promise<OutgoingAttachment[] | null> {
  const out: OutgoingAttachment[] = []
  for (const row of rows) {
    const blob = row.storageId === undefined ? null : await ctx.storage.get(row.storageId)
    if (blob === null) return null
    out.push({
      filename: row.fileName,
      content: bytesToBase64(new Uint8Array(await blob.arrayBuffer())),
      content_type: row.contentType,
    })
  }
  return out
}

export function requestOf(
  { message }: Outgoing,
  attachments: readonly OutgoingAttachment[],
): SendRequest {
  const headers: Record<string, string> = { 'Message-ID': `<${message.messageId}>` }
  if (message.inReplyTo !== undefined) headers['In-Reply-To'] = `<${message.inReplyTo}>`
  if (message.references.length > 0) {
    headers['References'] = message.references.map((id) => `<${id}>`).join(' ')
  }
  return {
    from: message.from,
    to: message.to,
    cc: message.cc,
    bcc: message.bcc,
    subject: message.subject,
    text: message.bodyText ?? '',
    headers,
    attachments,
    tags: [{ name: MESSAGE_TAG, value: message._id }],
  }
}

type Attempt = SendResult | { kind: 'skip'; reason: string }

async function attempt(
  ctx: ActionCtx,
  messageDocId: Id<'messages'>,
  event: EventBuilder,
): Promise<Attempt> {
  const env = safeEnv()
  if (env === null) return { kind: 'rejected', code: 'CONFIG' }
  const flag = resolveFlag('mail.send', env.flags)
  event.add({ flag_value: flag.value, flag_source: flag.source })
  if (!flag.value) return { kind: 'rejected', code: 'SEND_OFF' }
  const bearer = env.secrets.RESEND_API_KEY
  if (bearer === undefined) return { kind: 'rejected', code: 'NO_API_KEY' }
  const outgoing = await ctx.runQuery(internal.compose.outgoing, { messageDocId })
  if (outgoing === null) return { kind: 'skip', reason: 'missing' }
  const { message } = outgoing
  if (message.resendEmailId !== undefined || message.deliveryStatus !== 'queued') {
    return { kind: 'skip', reason: 'already_handled' }
  }
  const attachments = await attachmentsOf(ctx, outgoing.attachments)
  if (attachments === null) return { kind: 'rejected', code: 'ATTACHMENT_MISSING' }
  event.add({
    recipients: message.to.length + message.cc.length + message.bcc.length,
    attachments: attachments.length,
    is_reply: message.inReplyTo !== undefined,
  })
  return postEmail(bearer, idempotencyKeyOf(messageDocId), requestOf(outgoing, attachments))
}

export const deliver = internalAction({
  args: { messageDocId: v.id('messages'), attempt: v.number() },
  returns: v.null(),
  handler: (ctx, args): Promise<null> =>
    withWideEvent({ kind: 'action', name: 'delivery:deliver' }, async (event) => {
      event.add({ attempt: args.attempt })
      const result = await attempt(ctx, args.messageDocId, event)
      event.add({ result: result.kind })
      if (result.kind === 'skip') {
        event.add({ reason: result.reason })
        return null
      }
      if (result.kind === 'sent') {
        event.add({ resend_id: result.id })
        await ctx.runMutation(internal.delivery.recordSendResult, {
          messageDocId: args.messageDocId,
          outcome: { kind: 'sent', resendEmailId: result.id },
        })
        return null
      }
      event.add({ code: result.code })
      const next = args.attempt + 1
      if (result.kind === 'retry' && next < MAIL_LIMITS.sendAttempts) {
        await ctx.scheduler.runAfter(
          MAIL_LIMITS.sendRetryBaseMs * 2 ** args.attempt,
          internal.delivery.deliver,
          { messageDocId: args.messageDocId, attempt: next },
        )
        return null
      }
      await ctx.runMutation(internal.delivery.recordSendResult, {
        messageDocId: args.messageDocId,
        outcome: { kind: 'failed', code: result.code },
      })
      return null
    }),
})

async function findTarget(
  ctx: MutationCtx,
  resendEmailId: ResendEmailId,
  messageTag: string | undefined,
): Promise<Doc<'messages'> | null> {
  const byResend = await ctx.db
    .query('messages')
    .withIndex('by_resend_email_id', (q) => q.eq('resendEmailId', resendEmailId))
    .first()
  if (byResend !== null) return byResend
  const id = messageTag === undefined ? null : ctx.db.normalizeId('messages', messageTag)
  return id === null ? null : ctx.db.get(id)
}

export const applyDeliveryEvent = internalMutation({
  args: {
    eventType: v.string(),
    resendEmailId: vResendEmailId,
    messageTag: v.optional(v.string()),
    providerMessageId: v.optional(vMessageId),
  },
  returns: v.object({ matched: v.boolean(), changed: v.boolean() }),
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'delivery:applyDeliveryEvent' }, async (event) => {
      event.add({ event_type: args.eventType.slice(0, MAIL_LIMITS.eventTypeChars) })
      const incoming = deliveryStatusOfEvent(args.eventType)
      const target = await findTarget(ctx, args.resendEmailId, args.messageTag)
      if (incoming === null || target?.direction !== 'outbound') {
        event.add({ matched: target !== null, known_type: incoming !== null })
        return { matched: target !== null, changed: false }
      }
      const status = nextDeliveryStatus(target.deliveryStatus, incoming)
      const patch = {
        ...(status === target.deliveryStatus ? {} : { deliveryStatus: status }),
        ...(target.resendEmailId === undefined ? { resendEmailId: args.resendEmailId } : {}),
        ...(args.providerMessageId === undefined || args.providerMessageId === target.messageId
          ? {}
          : { messageId: args.providerMessageId }),
      }
      const changed = Object.keys(patch).length > 0
      if (changed) await patchDelivery(ctx, target._id, patch)
      event.add({ matched: true, changed, status })
      return { matched: true, changed }
    }),
})

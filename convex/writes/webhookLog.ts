import { ConvexError } from 'convex/values'
import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import type { ResendEmailId, SvixId } from '../lib/brand'
import { MAIL_LIMITS, within } from '../lib/mailLimits'

export type WebhookClaim =
  { claimed: true; id: Id<'webhookLog'> } | { claimed: false; reason: 'duplicate' | 'rate_limited' }

const RATE_WINDOW_MS = 60 * 1000

export async function claimWebhook(
  ctx: MutationCtx,
  claim: {
    svixId: SvixId
    eventType: string
    receivedAt: number
    resendEmailId?: ResendEmailId | undefined
  },
): Promise<WebhookClaim> {
  if (!within(claim.eventType, MAIL_LIMITS.eventTypeChars)) {
    throw new ConvexError({ code: 'EVENT_TYPE_TOO_LONG' })
  }
  const seen = await ctx.db
    .query('webhookLog')
    .withIndex('by_svix_id', (q) => q.eq('svixId', claim.svixId))
    .first()
  if (seen !== null) return { claimed: false, reason: 'duplicate' }
  const recent = await ctx.db
    .query('webhookLog')
    .withIndex('by_received', (q) => q.gt('receivedAt', claim.receivedAt - RATE_WINDOW_MS))
    .take(MAIL_LIMITS.webhookClaimsPerMinute)
  if (recent.length >= MAIL_LIMITS.webhookClaimsPerMinute) {
    return { claimed: false, reason: 'rate_limited' }
  }
  const id = await ctx.db.insert('webhookLog', {
    svixId: claim.svixId,
    eventType: claim.eventType,
    receivedAt: claim.receivedAt,
    status: 'received',
    ...(claim.resendEmailId === undefined ? {} : { resendEmailId: claim.resendEmailId }),
  })
  return { claimed: true, id }
}

export async function finishWebhook(
  ctx: MutationCtx,
  id: Id<'webhookLog'>,
  result:
    | { status: 'processed'; messageDocId: Id<'messages'> | undefined }
    | { status: 'failed'; errorCode: string },
): Promise<void> {
  if (result.status === 'failed') {
    if (!within(result.errorCode, MAIL_LIMITS.errorCodeChars)) {
      throw new ConvexError({ code: 'ERROR_CODE_TOO_LONG' })
    }
    await ctx.db.patch(id, { status: 'failed', errorCode: result.errorCode })
    return
  }
  await ctx.db.patch(id, {
    status: 'processed',
    ...(result.messageDocId === undefined ? {} : { messageDocId: result.messageDocId }),
  })
}

export async function pruneWebhookLog(
  ctx: MutationCtx,
  olderThan: number,
  limit: number,
): Promise<number> {
  const old = await ctx.db
    .query('webhookLog')
    .withIndex('by_received', (q) => q.lt('receivedAt', olderThan))
    .take(limit)
  for (const row of old) await ctx.db.delete(row._id)
  return old.length
}

import type { MutationCtx } from '../_generated/server'
import type { RateWindow } from '../rules/authRateLimit'

export async function readSendLimit(ctx: MutationCtx, bucket: string): Promise<RateWindow | null> {
  const row = await ctx.db
    .query('sendLimits')
    .withIndex('by_bucket', (q) => q.eq('bucket', bucket))
    .unique()
  return row === null ? null : { count: row.count, windowStart: row.windowStart }
}

export async function saveSendLimit(
  ctx: MutationCtx,
  bucket: string,
  next: RateWindow,
): Promise<void> {
  const row = await ctx.db
    .query('sendLimits')
    .withIndex('by_bucket', (q) => q.eq('bucket', bucket))
    .unique()
  if (row) await ctx.db.patch(row._id, { count: next.count, windowStart: next.windowStart })
  else await ctx.db.insert('sendLimits', { bucket, ...next })
}

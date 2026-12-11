import type { RateWindow } from '../rules/authRateLimit'
import type { MutationCtx } from '../_generated/server'

export async function readAuthRateLimit(ctx: MutationCtx, bucket: string) {
  return ctx.db
    .query('authRateLimits')
    .withIndex('by_bucket', (q) => q.eq('bucket', bucket))
    .unique()
}

export async function saveAuthRateLimit(
  ctx: MutationCtx,
  bucket: string,
  next: RateWindow,
): Promise<void> {
  const row = await readAuthRateLimit(ctx, bucket)
  if (row) await ctx.db.patch(row._id, { count: next.count, windowStart: next.windowStart })
  else await ctx.db.insert('authRateLimits', { bucket, ...next })
}

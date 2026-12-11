import { v } from 'convex/values'
import { internalMutation } from './_generated/server'
import { nowMs } from './lib/time'
import { withWideEvent } from './lib/wideEvent'
import { consumeWindow } from './rules/authRateLimit'
import { readAuthRateLimit, saveAuthRateLimit } from './writes/authRateLimits'

export const consume = internalMutation({
  args: { bucket: v.string(), window: v.number(), max: v.number() },
  returns: v.object({ allowed: v.boolean(), retryAfter: v.union(v.number(), v.null()) }),
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'authRateLimit:consume' }, async (event) => {
      const bucket = args.bucket
      const row = await readAuthRateLimit(ctx, bucket)
      const decision = consumeWindow(row, { window: args.window, max: args.max }, nowMs())
      event.add({ bucket, allowed: decision.allowed })
      if (!decision.allowed) return { allowed: false, retryAfter: decision.retryAfter }
      await saveAuthRateLimit(ctx, bucket, decision.next)
      return { allowed: true, retryAfter: null }
    }),
})

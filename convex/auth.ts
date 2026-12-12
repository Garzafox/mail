import { createClient, type GenericCtx } from '@convex-dev/better-auth'
import { convex } from '@convex-dev/better-auth/plugins'
import { isRunMutationCtx } from '@convex-dev/better-auth/utils'
import type { BetterAuthRateLimitStorage } from 'better-auth'
import { betterAuth } from 'better-auth/minimal'
import authConfig from './auth.config'
import { EMAIL_VERIFIED_CLAIM } from './lib/allowedAccount'
import { buildAuthOptions } from './lib/authOptions'
import { convexEnv } from './lib/env'
import { components, internal } from './_generated/api'
import type { DataModel } from './_generated/dataModel'

export const authComponent = createClient<DataModel>(components.betterAuth)

export function convexRateLimitStorage(ctx: GenericCtx<DataModel>): BetterAuthRateLimitStorage {
  return {
    consume: (bucket, rule) =>
      isRunMutationCtx(ctx)
        ? ctx.runMutation(internal.authRateLimit.consume, { bucket, ...rule })
        : Promise.resolve({ allowed: false, retryAfter: rule.window }),
  }
}

export function createAuth(ctx: GenericCtx<DataModel>) {
  const options = buildAuthOptions({
    env: convexEnv(),
    rateLimitStorage: convexRateLimitStorage(ctx),
  })
  return betterAuth({
    ...options,
    database: authComponent.adapter(ctx),
    plugins: [
      ...options.plugins,
      convex({
        authConfig,
        jwt: {
          definePayload: ({ user }) => ({
            email: user.email,
            [EMAIL_VERIFIED_CLAIM]: user.emailVerified,
          }),
        },
      }),
    ],
  })
}

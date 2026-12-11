import { customMutation, customQuery } from 'convex-helpers/server/customFunctions'
import { ConvexError } from 'convex/values'
import { requireAllowedAccount } from './allowedAccount'
import { mutation, query, type MutationCtx, type QueryCtx } from '../_generated/server'

export const publicQuery = query
export const publicMutation = mutation

async function requireIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new ConvexError({ code: 'UNAUTHENTICATED' })
  return identity
}

export const authedQuery = customQuery(query, {
  args: {},
  input: async (ctx) => ({ ctx: { identity: await requireIdentity(ctx) }, args: {} }),
})

export const authedMutation = customMutation(mutation, {
  args: {},
  input: async (ctx) => ({ ctx: { identity: await requireIdentity(ctx) }, args: {} }),
})

export const allowedQuery = customQuery(query, {
  args: {},
  input: async (ctx) => {
    const identity = await requireIdentity(ctx)
    requireAllowedAccount(identity)
    return { ctx: { identity }, args: {} }
  },
})

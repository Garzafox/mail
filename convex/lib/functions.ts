import { customMutation, customQuery } from 'convex-helpers/server/customFunctions'
import { ConvexError } from 'convex/values'
import { mutation, query, type MutationCtx, type QueryCtx } from '../_generated/server'
import { requireAllowedAccount } from './allowedAccount'

export const publicQuery = query
export const publicMutation = mutation

const guarded = new WeakSet<object>()

export function isGuarded(fn: unknown): boolean {
  return (typeof fn === 'object' || typeof fn === 'function') && fn !== null && guarded.has(fn)
}

function markGuarded<T extends object>(fn: T): T {
  guarded.add(fn)
  return fn
}

async function requireIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new ConvexError({ code: 'UNAUTHENTICATED' })
  requireAllowedAccount(identity)
  return identity
}

const authedQueryBuilder = customQuery(query, {
  args: {},
  input: async (ctx) => ({ ctx: { identity: await requireIdentity(ctx) }, args: {} }),
})

const authedMutationBuilder = customMutation(mutation, {
  args: {},
  input: async (ctx) => ({ ctx: { identity: await requireIdentity(ctx) }, args: {} }),
})

export const authedQuery: typeof authedQueryBuilder = (definition) =>
  markGuarded(authedQueryBuilder(definition))

export const authedMutation: typeof authedMutationBuilder = (definition) =>
  markGuarded(authedMutationBuilder(definition))

export const allowedQuery = authedQuery

export const allowedMutation = authedMutation

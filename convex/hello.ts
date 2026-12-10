import { v } from 'convex/values'
import { authedMutation, authedQuery, publicQuery } from './lib/functions'
import { convexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { withWideEvent } from './lib/wideEvent'
import { pickGreeting } from './rules/greetingRules'
import { saveGreeting } from './writes/greetings'

export const greeting = publicQuery({
  args: {},
  returns: v.string(),
  handler: (ctx) =>
    withWideEvent({ kind: 'query', name: 'hello:greeting' }, async (event) => {
      const flag = resolveFlag('hello.read_from_db', convexEnv().flags)
      const row = flag.value ? await ctx.db.query('greetings').first() : null
      event.add({ flag_value: flag.value, flag_source: flag.source, stored: row !== null })
      return pickGreeting({ stored: row?.message, readFromDb: flag.value })
    }),
})

export const whoami = authedQuery({
  args: {},
  returns: v.string(),
  handler: (ctx) => Promise.resolve(ctx.identity.subject),
})

export const setGreeting = authedMutation({
  args: { message: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await saveGreeting(ctx, args.message)
    return null
  },
})

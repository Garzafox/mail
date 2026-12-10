import type { MutationCtx } from '../_generated/server'

export async function saveGreeting(ctx: MutationCtx, message: string): Promise<void> {
  const row = await ctx.db.query('greetings').first()
  if (row) await ctx.db.patch(row._id, { message })
  else await ctx.db.insert('greetings', { message })
}

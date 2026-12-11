import { v } from 'convex/values'
import { internalQuery } from './_generated/server'

export const forDownload = internalQuery({
  args: { raw: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('attachments', args.raw)
    if (id === null) return null
    const row = await ctx.db.get(id)
    if (row?.status !== 'stored' || row.storageId === undefined) return null
    return { fileName: row.fileName, storageId: row.storageId }
  },
})

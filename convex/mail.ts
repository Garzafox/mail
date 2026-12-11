import { paginationOptsValidator } from 'convex/server'
import { allowedQuery } from './lib/functions'
import { vThreadId } from './lib/brand'
import { clampPage, MAIL_LIMITS } from './lib/mailLimits'
import { vFolder } from './schema'

export const listFolder = allowedQuery({
  args: { folder: vFolder, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query('messages')
      .withIndex('by_folder_sort', (q) => q.eq('folder', args.folder))
      .order('desc')
      .paginate({ ...args.paginationOpts, numItems: clampPage(args.paginationOpts.numItems) })
    return {
      ...page,
      page: page.page.map(({ bodyText: _text, bodyHtml: _html, bcc: _bcc, ...summary }) => summary),
    }
  },
})

export const getThread = allowedQuery({
  args: { threadId: vThreadId },
  handler: async (ctx, args) => {
    const thread = await ctx.db
      .query('threads')
      .withIndex('by_thread_id', (q) => q.eq('threadId', args.threadId))
      .first()
    if (thread === null) return null
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_thread_sort', (q) => q.eq('threadId', args.threadId))
      .take(MAIL_LIMITS.threadMessages)
    const attachments = await Promise.all(
      messages.map((message) =>
        ctx.db
          .query('attachments')
          .withIndex('by_message', (q) => q.eq('messageDocId', message._id))
          .take(MAIL_LIMITS.attachmentsPerMessage),
      ),
    )
    return {
      thread,
      messages: messages.map((message, i) => ({ message, attachments: attachments[i] ?? [] })),
    }
  },
})

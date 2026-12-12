import { paginationOptsValidator } from 'convex/server'
import { ConvexError, v } from 'convex/values'
import { allowedMutation, allowedQuery } from './lib/functions'
import { withWideEvent } from './lib/wideEvent'
import { nowMs } from './lib/time'
import { nextPlacement, type FolderAction } from './rules/folders'
import { markRead, markUnread, placeMessage, threadMessages } from './writes/messages'
import { adjustUnread } from './writes/threads'
import { vThreadId } from './lib/brand'
import { clampPage, MAIL_LIMITS } from './lib/mailLimits'
import type { Doc } from './_generated/dataModel'
import { vFolder } from './schema'
import { convexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { summarizeHealth } from './rules/health'
import { SEND_BUCKETS } from './rules/sendQuota'

export const listFolder = allowedQuery({
  args: {
    folder: vFolder,
    unreadOnly: v.optional(v.boolean()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const ordered = ctx.db
      .query('messages')
      .withIndex('by_folder_sort', (q) => q.eq('folder', args.folder))
      .order('desc')
    const listed = args.unreadOnly ? ordered.filter((q) => q.eq(q.field('isRead'), false)) : ordered
    const page = await listed.paginate({
      ...args.paginationOpts,
      numItems: clampPage(args.paginationOpts.numItems),
    })
    return {
      ...page,
      page: page.page.map(({ bodyText: _text, bodyHtml: _html, bcc: _bcc, ...summary }) => summary),
    }
  },
})

export const inboxUnread = allowedQuery({
  args: {},
  handler: async (ctx) => {
    const newest = await ctx.db
      .query('messages')
      .withIndex('by_folder_sort', (q) => q.eq('folder', 'inbox'))
      .order('desc')
      .take(MAIL_LIMITS.unreadScan)
    return {
      count: newest.filter((message) => !message.isRead).length,
      capped: newest.length >= MAIL_LIMITS.unreadScan,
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
      messages: messages.map(({ bodyTextFile, bodyHtmlFile, ...message }, i) => ({
        message,
        attachments: (attachments[i] ?? []).map(({ storageId: _storage, ...row }) => row),
        bodyTextInFile: bodyTextFile !== undefined,
        bodyHtmlInFile: bodyHtmlFile !== undefined,
      })),
    }
  },
})

export const markThreadRead = allowedMutation({
  args: { threadId: vThreadId },
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'mail:markThreadRead' }, async (event) => {
      let flipped = 0
      for (const message of await threadMessages(ctx, args.threadId)) {
        if (await markRead(ctx, message)) flipped += 1
      }
      if (flipped > 0) await adjustUnread(ctx, args.threadId, -flipped)
      event.add({ flipped })
      return flipped
    }),
})

export const markThreadUnread = allowedMutation({
  args: { threadId: vThreadId },
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'mail:markThreadUnread' }, async (event) => {
      const flipped = await unreadLatest(ctx, args.threadId)
      event.add({ flipped })
      return flipped
    }),
})

async function unreadLatest(
  ctx: Parameters<typeof threadMessages>[0],
  threadId: Parameters<typeof threadMessages>[1],
): Promise<number> {
  const latest = (await threadMessages(ctx, threadId)).findLast(
    (message) => message.direction === 'inbound',
  )
  if (latest === undefined || !(await markUnread(ctx, latest))) return 0
  await adjustUnread(ctx, threadId, 1)
  return 1
}

async function moveThread(
  ctx: Parameters<typeof threadMessages>[0],
  threadId: Parameters<typeof threadMessages>[1],
  action: FolderAction,
  folder: Doc<'messages'>['folder'],
): Promise<number> {
  const now = nowMs()
  let moved = 0
  for (const message of await threadMessages(ctx, threadId)) {
    if (message.folder !== folder) continue
    const placement = nextPlacement(action, message, now)
    if (placement === null) continue
    await placeMessage(ctx, message, placement)
    moved += 1
  }
  return moved
}

const moveArgs = { threadId: vThreadId, from: vFolder }

function mover(action: FolderAction) {
  return (
    ctx: Parameters<typeof threadMessages>[0],
    args: { threadId: Parameters<typeof threadMessages>[1]; from: Doc<'messages'>['folder'] },
  ) =>
    withWideEvent({ kind: 'mutation', name: `mail:${action}Thread` }, async (event) => {
      const moved = await moveThread(ctx, args.threadId, action, args.from)
      event.add({ moved, from: args.from })
      return moved
    })
}

export const archiveThread = allowedMutation({ args: moveArgs, handler: mover('archive') })
export const trashThread = allowedMutation({ args: moveArgs, handler: mover('trash') })
export const restoreThread = allowedMutation({ args: moveArgs, handler: mover('restore') })

export const health = allowedQuery({
  args: {},
  handler: async (ctx) => {
    const env = convexEnv()
    const webhooks = await ctx.db
      .query('webhookLog')
      .withIndex('by_received')
      .order('desc')
      .take(MAIL_LIMITS.healthWebhookRows)
    const sent = await ctx.db
      .query('messages')
      .withIndex('by_folder_sort', (q) => q.eq('folder', 'sent'))
      .order('desc')
      .take(MAIL_LIMITS.healthSentRows)
    const day = await ctx.db
      .query('sendLimits')
      .withIndex('by_bucket', (q) => q.eq('bucket', SEND_BUCKETS.day))
      .unique()
    return summarizeHealth({
      now: nowMs(),
      webhooks,
      sent,
      day,
      ingestOn: resolveFlag('mail.ingest', env.flags).value,
      sendOn: resolveFlag('mail.send', env.flags).value,
    })
  },
})

const vBulkAction = v.union(v.literal('archive'), v.literal('trash'), v.literal('unread'))

export const bulkThreads = allowedMutation({
  args: { threadIds: v.array(vThreadId), from: vFolder, action: vBulkAction },
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'mail:bulkThreads' }, async (event) => {
      const threadIds = [...new Set(args.threadIds)]
      event.add({ action: args.action, from: args.from, requested: threadIds.length })
      if (threadIds.length > MAIL_LIMITS.bulkThreads) {
        throw new ConvexError({ code: 'BULK_TOO_LARGE' })
      }
      let changed = 0
      for (const threadId of threadIds) {
        changed +=
          args.action === 'unread'
            ? await unreadLatest(ctx, threadId)
            : await moveThread(ctx, threadId, args.action, args.from)
      }
      event.add({ changed })
      return changed
    }),
})

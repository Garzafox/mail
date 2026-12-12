import { paginationOptsValidator } from 'convex/server'
import { allowedMutation, allowedQuery } from './lib/functions'
import { withWideEvent } from './lib/wideEvent'
import { nowMs } from './lib/time'
import { nextPlacement, type FolderAction } from './rules/folders'
import { markRead, placeMessage, threadMessages } from './writes/messages'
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

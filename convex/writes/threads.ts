import type { Doc } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import type { ThreadId } from '../lib/brand'

export type ThreadTouch = {
  threadId: ThreadId
  subject: string
  sortAt: number
  isRead: boolean
}

export async function touchThread(ctx: MutationCtx, touch: ThreadTouch): Promise<Doc<'threads'>> {
  const unread = touch.isRead ? 0 : 1
  const existing = await ctx.db
    .query('threads')
    .withIndex('by_thread_id', (q) => q.eq('threadId', touch.threadId))
    .first()
  if (existing === null) {
    const id = await ctx.db.insert('threads', {
      threadId: touch.threadId,
      subject: touch.subject,
      lastMessageAt: touch.sortAt,
      messageCount: 1,
      unreadCount: unread,
    })
    const created = await ctx.db.get(id)
    if (created === null) throw new Error('The thread row vanished inside one mutation')
    return created
  }
  await ctx.db.patch(existing._id, {
    lastMessageAt: Math.max(existing.lastMessageAt, touch.sortAt),
    messageCount: existing.messageCount + 1,
    unreadCount: existing.unreadCount + unread,
  })
  return { ...existing, messageCount: existing.messageCount + 1 }
}

export async function adjustUnread(ctx: MutationCtx, threadId: ThreadId, delta: number) {
  const thread = await ctx.db
    .query('threads')
    .withIndex('by_thread_id', (q) => q.eq('threadId', threadId))
    .first()
  if (thread === null) return
  await ctx.db.patch(thread._id, { unreadCount: Math.max(0, thread.unreadCount + delta) })
}

export async function forgetMessage(
  ctx: MutationCtx,
  threadId: ThreadId,
  wasUnread: boolean,
): Promise<void> {
  const thread = await ctx.db
    .query('threads')
    .withIndex('by_thread_id', (q) => q.eq('threadId', threadId))
    .first()
  if (thread === null) return
  if (thread.messageCount <= 1) {
    await ctx.db.delete(thread._id)
    return
  }
  await ctx.db.patch(thread._id, {
    messageCount: thread.messageCount - 1,
    unreadCount: Math.max(0, thread.unreadCount - (wasUnread ? 1 : 0)),
  })
}

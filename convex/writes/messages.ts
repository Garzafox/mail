import { ConvexError } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import type { ThreadId } from '../lib/brand'
import { MAIL_LIMITS, within } from '../lib/mailLimits'
import type { Placement } from '../rules/folders'
import { deleteAttachmentsOf } from './attachments'
import { forgetMessage } from './threads'

export type NewMessage = Omit<Doc<'messages'>, '_id' | '_creationTime'>

function fail(code: string): never {
  throw new ConvexError({ code })
}

export function assertMessageLimits(message: NewMessage): void {
  const lists = [message.to, message.cc, message.bcc]
  if (lists.some((list) => list.length > MAIL_LIMITS.recipientsPerField))
    fail('TOO_MANY_RECIPIENTS')
  if (message.references.length > MAIL_LIMITS.referencesPerMessage) fail('TOO_MANY_REFERENCES')
  if (!within(message.subject, MAIL_LIMITS.subjectChars)) fail('SUBJECT_TOO_LONG')
  if (!within(message.snippet, MAIL_LIMITS.snippetChars)) fail('SNIPPET_TOO_LONG')
  if (!within(message.fromName ?? '', MAIL_LIMITS.displayNameChars)) fail('NAME_TOO_LONG')
  if (message.attachmentCount > MAIL_LIMITS.attachmentsPerMessage) fail('TOO_MANY_ATTACHMENTS')
}

export async function insertMessage(
  ctx: MutationCtx,
  message: NewMessage,
): Promise<Id<'messages'>> {
  assertMessageLimits(message)
  return ctx.db.insert('messages', message)
}

export async function threadMessages(
  ctx: MutationCtx,
  threadId: ThreadId,
): Promise<Doc<'messages'>[]> {
  return ctx.db
    .query('messages')
    .withIndex('by_thread_sort', (q) => q.eq('threadId', threadId))
    .take(MAIL_LIMITS.threadMessages)
}

export async function placeMessage(
  ctx: MutationCtx,
  message: Doc<'messages'>,
  placement: Placement,
): Promise<void> {
  await ctx.db.patch(message._id, {
    folder: placement.folder,
    trashedAt: placement.trashedAt,
  })
}

export async function markRead(ctx: MutationCtx, message: Doc<'messages'>): Promise<boolean> {
  if (message.isRead) return false
  await ctx.db.patch(message._id, { isRead: true })
  return true
}

export async function markUnread(ctx: MutationCtx, message: Doc<'messages'>): Promise<boolean> {
  if (!message.isRead) return false
  await ctx.db.patch(message._id, { isRead: false })
  return true
}

export async function purgeMessage(ctx: MutationCtx, message: Doc<'messages'>): Promise<void> {
  await deleteAttachmentsOf(ctx, message._id)
  if (message.bodyTextFile !== undefined) await ctx.storage.delete(message.bodyTextFile)
  if (message.bodyHtmlFile !== undefined) await ctx.storage.delete(message.bodyHtmlFile)
  await ctx.db.delete(message._id)
  await forgetMessage(ctx, message.threadId, !message.isRead)
}

export async function expiredTrash(
  ctx: MutationCtx,
  cutoff: number,
  limit: number,
): Promise<Doc<'messages'>[]> {
  return ctx.db
    .query('messages')
    .withIndex('by_folder_trashed', (q) => q.eq('folder', 'trash').lte('trashedAt', cutoff))
    .take(limit)
}

export type DeliveryPatch = Partial<
  Pick<Doc<'messages'>, 'deliveryStatus' | 'deliveryError' | 'resendEmailId' | 'messageId'>
>

export async function patchDelivery(
  ctx: MutationCtx,
  id: Id<'messages'>,
  patch: DeliveryPatch,
): Promise<void> {
  if (patch.deliveryError !== undefined && !within(patch.deliveryError, MAIL_LIMITS.errorCodeChars))
    fail('ERROR_CODE_TOO_LONG')
  await ctx.db.patch(id, patch)
}

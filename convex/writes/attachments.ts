import { ConvexError } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { MAIL_LIMITS, within } from '../lib/mailLimits'

export type NewAttachment = Omit<Doc<'attachments'>, '_id' | '_creationTime'>

function fail(code: string): never {
  throw new ConvexError({ code })
}

export function assertAttachmentLimits(attachment: NewAttachment): void {
  if (attachment.size < 0 || attachment.size > MAIL_LIMITS.attachmentBytes)
    fail('ATTACHMENT_TOO_BIG')
  if (!within(attachment.fileName, MAIL_LIMITS.fileNameChars)) fail('FILE_NAME_TOO_LONG')
  if (!within(attachment.contentType, MAIL_LIMITS.contentTypeChars)) fail('CONTENT_TYPE_TOO_LONG')
  if (!within(attachment.contentId ?? '', MAIL_LIMITS.contentIdChars)) fail('CONTENT_ID_TOO_LONG')
}

export async function insertAttachment(
  ctx: MutationCtx,
  attachment: NewAttachment,
): Promise<Id<'attachments'>> {
  assertAttachmentLimits(attachment)
  const existing = await ctx.db
    .query('attachments')
    .withIndex('by_message', (q) => q.eq('messageDocId', attachment.messageDocId))
    .take(MAIL_LIMITS.attachmentsPerMessage)
  if (existing.length >= MAIL_LIMITS.attachmentsPerMessage) fail('TOO_MANY_ATTACHMENTS')
  return ctx.db.insert('attachments', attachment)
}

export async function recordAttachmentResult(
  ctx: MutationCtx,
  id: Id<'attachments'>,
  result: { status: 'stored'; storageId: Id<'_storage'> } | { status: 'failed' },
): Promise<void> {
  if (result.status === 'stored') {
    await ctx.db.patch(id, { status: 'stored', storageId: result.storageId })
  } else {
    await ctx.db.patch(id, { status: 'failed' })
  }
}

export async function deleteAttachmentsOf(
  ctx: MutationCtx,
  messageDocId: Id<'messages'>,
): Promise<number> {
  const rows = await ctx.db
    .query('attachments')
    .withIndex('by_message', (q) => q.eq('messageDocId', messageDocId))
    .take(MAIL_LIMITS.attachmentsPerMessage)
  for (const row of rows) {
    if (row.storageId !== undefined) await ctx.storage.delete(row.storageId)
    await ctx.db.delete(row._id)
  }
  return rows.length
}

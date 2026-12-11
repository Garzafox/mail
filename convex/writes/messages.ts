import { ConvexError } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { MAIL_LIMITS, within } from '../lib/mailLimits'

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

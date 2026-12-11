import { messageIdOf, threadIdOfMessage, type MessageId, type ThreadId } from '../lib/brand'
import { MAIL_LIMITS } from '../lib/mailLimits'

export function parseReferences(raw: string | undefined): MessageId[] {
  if (raw === undefined) return []
  const ids: MessageId[] = []
  for (const token of raw.split(/\s+/)) {
    const id = messageIdOf(token)
    if (id !== null && !ids.includes(id)) ids.push(id)
  }
  return ids.slice(-MAIL_LIMITS.referencesPerMessage)
}

export function lookupOrder(
  inReplyTo: MessageId | undefined,
  references: readonly MessageId[],
): MessageId[] {
  const ordered = [...(inReplyTo === undefined ? [] : [inReplyTo]), ...[...references].reverse()]
  return [...new Set(ordered)].slice(0, MAIL_LIMITS.referencesPerMessage)
}

export function newThreadId(messageId: MessageId): ThreadId {
  return threadIdOfMessage(messageId)
}

export function normalizeSubject(subject: string): string {
  return subject.replace(/^\s*((re|fwd?)\s*:\s*)+/i, '').trim()
}

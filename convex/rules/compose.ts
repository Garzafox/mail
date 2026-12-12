import { emailOf, messageIdOf, type Email, type MessageId } from '../lib/brand'
import { MAIL_LIMITS, utf8Bytes } from '../lib/mailLimits'

export const RECIPIENT_FIELDS = ['to', 'cc', 'bcc'] as const

export type RecipientField = (typeof RECIPIENT_FIELDS)[number]

export type Recipients = Readonly<Record<RecipientField, readonly Email[]>>

export type RawRecipients = Readonly<Record<RecipientField, readonly string[]>>

export type ReplyMode = 'reply' | 'replyAll'

export type ComposeProblem =
  | Readonly<{ code: 'INVALID_ADDRESS'; field: RecipientField }>
  | Readonly<{ code: 'TOO_MANY_RECIPIENTS'; field: RecipientField }>
  | Readonly<{
      code:
        | 'NO_RECIPIENTS'
        | 'SUBJECT_TOO_LONG'
        | 'BODY_TOO_BIG'
        | 'TOO_MANY_ATTACHMENTS'
        | 'ATTACHMENTS_TOO_BIG'
        | 'BAD_FILE_NAME'
        | 'BAD_SEND_KEY'
    }>

export type Parsed<T> =
  Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; problem: ComposeProblem }>

export type ParentMessage = Readonly<{
  messageId: MessageId
  from: Email
  to: readonly Email[]
  cc: readonly Email[]
  subject: string
  references: readonly MessageId[]
}>

const SEND_KEY = /^[A-Za-z0-9_-]{8,64}$/
const LINE_BREAKS = /[\r\n\t\v\f]+/g
const FILE_NAME_BANNED = new Set(['/', '\\', '"'])
const DEL = 0x7f
const FIRST_PRINTABLE = 0x20

function safeChar(char: string): string {
  const code = char.charCodeAt(0)
  return code < FIRST_PRINTABLE || code === DEL || FILE_NAME_BANNED.has(char) ? '_' : char
}
const REPLY_PREFIX = /^\s*re\s*:/i

function parseField(field: RecipientField, raw: readonly string[]): Parsed<Email[]> {
  if (raw.length > MAIL_LIMITS.recipientsPerField) {
    return { ok: false, problem: { code: 'TOO_MANY_RECIPIENTS', field } }
  }
  const out: Email[] = []
  for (const value of raw) {
    const email = emailOf(value)
    if (email === null) return { ok: false, problem: { code: 'INVALID_ADDRESS', field } }
    out.push(email)
  }
  return { ok: true, value: out }
}

export function dedupeRecipients(recipients: Recipients, drop: readonly Email[] = []): Recipients {
  const seen = new Set<Email>(drop)
  const keep = (list: readonly Email[]) =>
    list.filter((email) => {
      if (seen.has(email)) return false
      seen.add(email)
      return true
    })
  const to = keep(recipients.to)
  const cc = keep(recipients.cc)
  const bcc = keep(recipients.bcc)
  return { to, cc, bcc }
}

export function parseRecipients(raw: RawRecipients): Parsed<Recipients> {
  const to = parseField('to', raw.to)
  if (!to.ok) return to
  const cc = parseField('cc', raw.cc)
  if (!cc.ok) return cc
  const bcc = parseField('bcc', raw.bcc)
  if (!bcc.ok) return bcc
  const recipients = dedupeRecipients({ to: to.value, cc: cc.value, bcc: bcc.value })
  if (RECIPIENT_FIELDS.every((field) => recipients[field].length === 0)) {
    return { ok: false, problem: { code: 'NO_RECIPIENTS' } }
  }
  return { ok: true, value: recipients }
}

export function cleanSubject(subject: string): Parsed<string> {
  const clean = subject.replace(LINE_BREAKS, ' ').trim()
  if (clean.length > MAIL_LIMITS.subjectChars) {
    return { ok: false, problem: { code: 'SUBJECT_TOO_LONG' } }
  }
  return { ok: true, value: clean }
}

export function checkBody(body: string): Parsed<string> {
  if (utf8Bytes(body) > MAIL_LIMITS.outgoingBodyBytes) {
    return { ok: false, problem: { code: 'BODY_TOO_BIG' } }
  }
  return { ok: true, value: body }
}

export function cleanFileName(name: string): Parsed<string> {
  const clean = Array.from(name, safeChar).join('').trim()
  if (clean.length === 0 || clean.length > MAIL_LIMITS.fileNameChars) {
    return { ok: false, problem: { code: 'BAD_FILE_NAME' } }
  }
  return { ok: true, value: clean }
}

export function checkAttachmentSizes(sizes: readonly number[]): Parsed<number> {
  if (sizes.length > MAIL_LIMITS.attachmentsPerMessage) {
    return { ok: false, problem: { code: 'TOO_MANY_ATTACHMENTS' } }
  }
  const total = sizes.reduce((sum, size) => sum + size, 0)
  if (sizes.some((size) => size < 0) || total > MAIL_LIMITS.outgoingAttachmentBytes) {
    return { ok: false, problem: { code: 'ATTACHMENTS_TOO_BIG' } }
  }
  return { ok: true, value: total }
}

export function checkSendKey(key: string): Parsed<string> {
  return SEND_KEY.test(key)
    ? { ok: true, value: key }
    : { ok: false, problem: { code: 'BAD_SEND_KEY' } }
}

export function replySubject(subject: string): string {
  const clean = subject.replace(LINE_BREAKS, ' ').trim()
  const reply = REPLY_PREFIX.test(clean) ? clean : `Re: ${clean}`
  return reply.slice(0, MAIL_LIMITS.subjectChars)
}

export function replyReferences(parent: ParentMessage): MessageId[] {
  const chain = [...parent.references.filter((id) => id !== parent.messageId), parent.messageId]
  const max = MAIL_LIMITS.referencesPerMessage
  if (chain.length <= max) return chain
  return [...chain.slice(0, 1), ...chain.slice(-(max - 1))]
}

function capField(list: readonly Email[]): Email[] {
  return list.slice(0, MAIL_LIMITS.recipientsPerField)
}

export function replyRecipients(
  parent: ParentMessage,
  mode: ReplyMode,
  self: readonly Email[],
): Recipients {
  const fromSelf = self.includes(parent.from)
  const primary = fromSelf ? parent.to : [parent.from]
  const to = mode === 'reply' ? primary : [...primary, ...(fromSelf ? [] : parent.to)]
  const cc = mode === 'reply' ? [] : parent.cc
  const deduped = dedupeRecipients({ to, cc, bcc: [] }, self)
  return { to: capField(deduped.to), cc: capField(deduped.cc), bcc: [] }
}

export type ReplyDraft = Readonly<{
  recipients: Recipients
  subject: string
  inReplyTo: MessageId
  references: MessageId[]
}>

export function replyDraft(
  parent: ParentMessage,
  mode: ReplyMode,
  self: readonly Email[],
): ReplyDraft {
  return {
    recipients: replyRecipients(parent, mode, self),
    subject: replySubject(parent.subject),
    inReplyTo: parent.messageId,
    references: replyReferences(parent),
  }
}

export function outgoingMessageId(from: Email, random: string): MessageId | null {
  const domain = from.slice(from.lastIndexOf('@') + 1)
  return messageIdOf(`${random}@${domain}`)
}

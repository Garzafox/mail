import { ConvexError } from 'convex/values'
import type { Id } from '../../../convex/_generated/dataModel'
import { MAIL_LIMITS } from '../../../convex/lib/mailLimits'
import { z } from '../../global/zod.ts'

export type RecipientField = 'to' | 'cc' | 'bcc'

export type ReplyMode = 'reply' | 'replyAll'

export type Draft = Readonly<{
  to: readonly string[]
  cc: readonly string[]
  bcc: readonly string[]
  subject: string
  bodyText: string
}>

export type AttachedFile = Readonly<{
  key: string
  fileName: string
  size: number
  state: 'uploading' | 'ready' | 'failed'
  storageId?: Id<'_storage'>
}>

export type SendPayload = Draft &
  Readonly<{
    sendKey: string
    attachments: readonly Readonly<{ storageId: Id<'_storage'>; fileName: string }>[]
  }>

export type DeliveryView = Readonly<{
  deliveryStatus: 'queued' | 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed'
  deliveryError: string | null
}>

export const EMPTY_DRAFT: Draft = { to: [], cc: [], bcc: [], subject: '', bodyText: '' }

export const ATTACHMENT_LIMIT_BYTES = MAIL_LIMITS.outgoingAttachmentBytes
export const ATTACHMENT_LIMIT_COUNT = MAIL_LIMITS.attachmentsPerMessage
export const RECIPIENT_LIMIT = MAIL_LIMITS.recipientsPerField

const Address = z.string().trim().toLowerCase().pipe(z.email())

const SEPARATORS = /[\s,;]+/

export function splitAddresses(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = []
  const invalid: string[] = []
  for (const part of text.split(SEPARATORS)) {
    if (part.length === 0) continue
    const parsed = Address.safeParse(part.replace(/^<|>$/g, ''))
    if (parsed.success) valid.push(parsed.data)
    else invalid.push(part)
  }
  return { valid, invalid }
}

export function addAddresses(list: readonly string[], added: readonly string[]): string[] {
  const out = [...list]
  for (const address of added) {
    if (!out.includes(address)) out.push(address)
  }
  return out
}

export function recipientCount(draft: Draft): number {
  return draft.to.length + draft.cc.length + draft.bcc.length
}

export function totalBytes(files: readonly AttachedFile[]): number {
  return files.reduce((sum, file) => sum + file.size, 0)
}

export function fitsAttachments(files: readonly AttachedFile[], added: readonly File[]): boolean {
  const bytes = totalBytes(files) + added.reduce((sum, file) => sum + file.size, 0)
  return bytes <= ATTACHMENT_LIMIT_BYTES && files.length + added.length <= ATTACHMENT_LIMIT_COUNT
}

const UNITS = ['B', 'KB', 'MB'] as const
const STEP = 1024

export function formatBytes(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP
    unit += 1
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1
  return `${value.toFixed(digits)} ${UNITS[unit] ?? 'MB'}`
}

const ERROR_TEXT: Readonly<Record<string, string>> = {
  NO_RECIPIENTS: 'Add at least one recipient.',
  INVALID_ADDRESS: 'One address is not valid. Check the recipients.',
  TOO_MANY_RECIPIENTS: `A field can hold ${RECIPIENT_LIMIT} addresses or fewer.`,
  SUBJECT_TOO_LONG: 'The subject is too long.',
  BODY_TOO_BIG: 'The message is too long.',
  TOO_MANY_ATTACHMENTS: `Attach ${ATTACHMENT_LIMIT_COUNT} files or fewer.`,
  ATTACHMENTS_TOO_BIG: 'The files are larger than 20 MB in total.',
  ATTACHMENT_MISSING: 'A file did not upload. Remove it and attach it again.',
  BAD_FILE_NAME: 'A file has a name that the app cannot send.',
  DAILY_CAP: 'The app sent 100 messages today. Sending starts again at 00:00 UTC.',
  RATE_LIMIT: 'You sent many messages in one minute. Wait one minute, then send again.',
  SEND_OFF: 'Sending is off for now. Your message is not sent.',
  SEND_NOT_CONFIGURED: 'Sending is not set up yet. Your message is not sent.',
  PARENT_NOT_FOUND: 'The message that you reply to is gone.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  FORBIDDEN: 'This account cannot send mail.',
}

export const UNKNOWN_ERROR = 'The message is not sent. Try again.'

export function errorCodeOf(error: unknown): string | null {
  if (!(error instanceof ConvexError)) return null
  const data: unknown = error.data
  if (typeof data !== 'object' || data === null || !('code' in data)) return null
  return typeof data.code === 'string' ? data.code : null
}

export function errorText(error: unknown): string {
  const code = errorCodeOf(error)
  return (code === null ? undefined : ERROR_TEXT[code]) ?? UNKNOWN_ERROR
}

export const STATUS_TEXT: Readonly<Record<DeliveryView['deliveryStatus'], string>> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Not sent',
}

export const StorageIdSchema = z.object({
  storageId: z.string().min(1).pipe(z.custom<Id<'_storage'>>()),
})

export function newSendKey(): string {
  return crypto.randomUUID()
}

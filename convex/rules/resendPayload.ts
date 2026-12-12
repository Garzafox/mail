import { z } from 'zod'
import {
  emailOf,
  messageIdOf,
  resendEmailIdOf,
  type Email,
  type MessageId,
  type ResendEmailId,
} from '../lib/brand'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { MESSAGE_TAG, deliveryStatusOfEvent } from './delivery'

export const RECEIVED_EVENT = 'email.received'

export const UNKNOWN_SENDER: Email = z
  .string()
  .pipe(z.custom<Email>())
  .parse('unknown@unknown.invalid')

const FALLBACK_MESSAGE_DOMAIN = 'resend.invalid'
const ANGLE_ID = /<([^<>\s]+)>/g
const NAMED_ADDRESS = /^(.*)<([^<>]+)>\s*$/

const EventSchema = z.object({
  type: z.string().min(1).max(MAIL_LIMITS.eventTypeChars),
  data: z.looseObject({}),
})

const ReceivedDataSchema = z.object({
  email_id: z.string().transform((value, ctx) => {
    const id = resendEmailIdOf(value)
    if (id === null) ctx.addIssue({ code: 'custom', message: 'bad email id' })
    return id ?? z.NEVER
  }),
})

const TagListSchema = z.array(z.object({ name: z.string(), value: z.string() }))
const TagRecordSchema = z.record(z.string(), z.unknown())

const DeliveryDataSchema = z.object({
  email_id: ReceivedDataSchema.shape.email_id,
  tags: z.unknown().optional(),
})

function messageTagOf(tags: unknown): string | undefined {
  const list = TagListSchema.safeParse(tags)
  const value = list.success
    ? list.data.find((tag) => tag.name === MESSAGE_TAG)?.value
    : TagRecordSchema.safeParse(tags).data?.[MESSAGE_TAG]
  return typeof value === 'string' && value.length <= MAIL_LIMITS.messageTagChars
    ? value
    : undefined
}

const nullableText = z.string().nullish()
const addressList = z.array(z.string()).nullish()

const AttachmentMetaSchema = z.object({
  id: z.string().min(1).max(MAIL_LIMITS.fileNameChars),
  filename: nullableText,
  content_type: nullableText,
  content_id: nullableText,
  size: z.number().int().nonnegative(),
})

const ReceivedEmailSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: addressList,
  cc: addressList,
  bcc: addressList,
  subject: nullableText,
  html: nullableText,
  text: nullableText,
  message_id: nullableText,
  created_at: z.string(),
  headers: z.record(z.string(), z.unknown()).nullish(),
  attachments: z.array(AttachmentMetaSchema).nullish(),
})

const DownloadSchema = AttachmentMetaSchema.extend({
  download_url: z.url({ protocol: /^https$/ }),
})

const AttachmentListSchema = z.object({ data: z.array(DownloadSchema) })

const ReceivedListSchema = z.object({ data: z.array(z.object({ id: z.string() })) })

export type WebhookEvent =
  | { kind: 'received'; type: string; emailId: ResendEmailId }
  | { kind: 'delivery'; type: string; emailId: ResendEmailId; messageTag?: string }
  | { kind: 'other'; type: string }

export type ReceivedEmail = z.infer<typeof ReceivedEmailSchema>
export type AttachmentDownload = z.infer<typeof DownloadSchema>

function deliveryEvent(event: z.infer<typeof EventSchema>): WebhookEvent | null {
  const data = DeliveryDataSchema.safeParse(event.data)
  if (!data.success) return null
  const messageTag = messageTagOf(data.data.tags)
  return {
    kind: 'delivery',
    type: event.type,
    emailId: data.data.email_id,
    ...(messageTag === undefined ? {} : { messageTag }),
  }
}

export function parseWebhookEvent(json: unknown): WebhookEvent | null {
  const event = EventSchema.safeParse(json)
  if (!event.success) return null
  if (deliveryStatusOfEvent(event.data.type) !== null) return deliveryEvent(event.data)
  if (event.data.type !== RECEIVED_EVENT) return { kind: 'other', type: event.data.type }
  const data = ReceivedDataSchema.safeParse(event.data.data)
  if (!data.success) return null
  return { kind: 'received', type: event.data.type, emailId: data.data.email_id }
}

export function parseReceivedEmail(json: unknown): ReceivedEmail | null {
  const parsed = ReceivedEmailSchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

export function parseAttachmentList(json: unknown): AttachmentDownload[] | null {
  const parsed = AttachmentListSchema.safeParse(json)
  return parsed.success ? parsed.data.data : null
}

export function parseReceivedIds(json: unknown): ResendEmailId[] | null {
  const parsed = ReceivedListSchema.safeParse(json)
  if (!parsed.success) return null
  return parsed.data.data.flatMap((item) => {
    const id = resendEmailIdOf(item.id)
    return id === null ? [] : [id]
  })
}

export function headerValue(
  headers: Readonly<Record<string, unknown>> | null | undefined,
  name: string,
): string | undefined {
  if (headers === null || headers === undefined) return undefined
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name)
  const value = key === undefined ? undefined : headers[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.find((item) => typeof item === 'string')
  return undefined
}

export function angleIds(value: string | undefined): MessageId[] {
  if (value === undefined) return []
  return [...value.matchAll(ANGLE_ID)].flatMap(([, inner]) => {
    const id = messageIdOf(inner)
    return id === null ? [] : [id]
  })
}

export function messageIdFor(email: ReceivedEmail, emailId: ResendEmailId): MessageId {
  const fromField = messageIdOf(email.message_id ?? '')
  if (fromField !== null) return fromField
  const fromHeader = messageIdOf(headerValue(email.headers, 'message-id') ?? '')
  if (fromHeader !== null) return fromHeader
  return z.string().pipe(z.custom<MessageId>()).parse(`${emailId}@${FALLBACK_MESSAGE_DOMAIN}`)
}

export type ParsedAddress = { email: Email; name: string | undefined }

export function parseAddress(value: string): ParsedAddress | null {
  const named = NAMED_ADDRESS.exec(value)
  const address = named?.[2] ?? value
  const email = emailOf(address)
  if (email === null) return null
  const name = named?.[1]?.trim().replace(/^"(.*)"$/, '$1')
  return {
    email,
    name:
      name === undefined || name === '' ? undefined : name.slice(0, MAIL_LIMITS.displayNameChars),
  }
}

export function addressesOf(values: readonly string[] | null | undefined): Email[] {
  return (values ?? [])
    .flatMap((value) => {
      const parsed = parseAddress(value)
      return parsed === null ? [] : [parsed.email]
    })
    .slice(0, MAIL_LIMITS.recipientsPerField)
}

export type InboundAttachment = {
  fileName: string
  contentType: string
  size: number
  contentId?: string
  resendAttachmentId: string
}

export type InboundFields = {
  messageId: MessageId
  inReplyTo?: MessageId
  references: MessageId[]
  from: Email
  fromName?: string
  to: Email[]
  cc: Email[]
  bcc: Email[]
  subject: string
  resendEmailId: ResendEmailId
  attachments: InboundAttachment[]
  skippedAttachments: number
}

function attachmentOf(meta: z.infer<typeof AttachmentMetaSchema>): InboundAttachment {
  const contentId = meta.content_id?.slice(0, MAIL_LIMITS.contentIdChars)
  return {
    fileName: (meta.filename ?? 'attachment').slice(0, MAIL_LIMITS.fileNameChars),
    contentType: (meta.content_type ?? 'application/octet-stream').slice(
      0,
      MAIL_LIMITS.contentTypeChars,
    ),
    size: meta.size,
    resendAttachmentId: meta.id,
    ...(contentId === undefined || contentId === '' ? {} : { contentId }),
  }
}

export function inboundFields(email: ReceivedEmail, emailId: ResendEmailId): InboundFields {
  const sender = parseAddress(email.from)
  const [inReplyTo] = angleIds(headerValue(email.headers, 'in-reply-to'))
  const metas = email.attachments ?? []
  const fitting = metas.filter((meta) => meta.size <= MAIL_LIMITS.attachmentBytes)
  const kept = fitting.slice(0, MAIL_LIMITS.attachmentsPerMessage)
  return {
    messageId: messageIdFor(email, emailId),
    ...(inReplyTo === undefined ? {} : { inReplyTo }),
    references: angleIds(headerValue(email.headers, 'references')).slice(
      -MAIL_LIMITS.referencesPerMessage,
    ),
    from: sender?.email ?? UNKNOWN_SENDER,
    ...(sender?.name === undefined ? {} : { fromName: sender.name }),
    to: addressesOf(email.to),
    cc: addressesOf(email.cc),
    bcc: addressesOf(email.bcc),
    subject: (email.subject ?? '').slice(0, MAIL_LIMITS.subjectChars),
    resendEmailId: emailId,
    attachments: kept.map(attachmentOf),
    skippedAttachments: metas.length - kept.length,
  }
}

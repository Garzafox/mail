import type { Infer } from 'convex/values'
import { brandedString } from 'convex-helpers/validators'
import { z } from 'zod'

export const vEmail = brandedString('Email')
export const vUserSubject = brandedString('UserSubject')
export const vSessionToken = brandedString('SessionToken')

export const vMessageId = brandedString('MessageId')
export const vThreadId = brandedString('ThreadId')
export const vSvixId = brandedString('SvixId')
export const vResendEmailId = brandedString('ResendEmailId')

export type Email = Infer<typeof vEmail>
export type UserSubject = Infer<typeof vUserSubject>
export type SessionToken = Infer<typeof vSessionToken>
export type MessageId = Infer<typeof vMessageId>
export type ThreadId = Infer<typeof vThreadId>
export type SvixId = Infer<typeof vSvixId>
export type ResendEmailId = Infer<typeof vResendEmailId>

const EmailSchema = z.string().trim().toLowerCase().pipe(z.email()).pipe(z.custom<Email>())
const UserSubjectSchema = z.string().min(1).pipe(z.custom<UserSubject>())
const SessionTokenSchema = z.string().min(1).pipe(z.custom<SessionToken>())

const MESSAGE_ID_MAX = 998
const OPAQUE_ID_MAX = 255
const NO_SPACE_OR_ANGLE = /^[^\s<>]+$/

const MessageKeySchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^<|>$/g, ''))
  .pipe(z.string().min(1).max(MESSAGE_ID_MAX).regex(NO_SPACE_OR_ANGLE))
const MessageIdSchema = MessageKeySchema.pipe(z.custom<MessageId>())
const ThreadIdSchema = MessageKeySchema.pipe(z.custom<ThreadId>())
const SvixIdSchema = z
  .string()
  .min(1)
  .max(OPAQUE_ID_MAX)
  .regex(NO_SPACE_OR_ANGLE)
  .pipe(z.custom<SvixId>())
const ResendEmailIdSchema = z
  .string()
  .min(1)
  .max(OPAQUE_ID_MAX)
  .regex(NO_SPACE_OR_ANGLE)
  .pipe(z.custom<ResendEmailId>())

export function emailOf(value: unknown): Email | null {
  const parsed = EmailSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function userSubjectOf(value: unknown): UserSubject | null {
  const parsed = UserSubjectSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function sessionTokenOf(value: unknown): SessionToken | null {
  const parsed = SessionTokenSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function messageIdOf(value: unknown): MessageId | null {
  const parsed = MessageIdSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function threadIdOf(value: unknown): ThreadId | null {
  const parsed = ThreadIdSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function svixIdOf(value: unknown): SvixId | null {
  const parsed = SvixIdSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function resendEmailIdOf(value: unknown): ResendEmailId | null {
  const parsed = ResendEmailIdSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function threadIdOfMessage(messageId: MessageId): ThreadId {
  return ThreadIdSchema.parse(messageId)
}

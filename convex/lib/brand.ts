import type { Infer } from 'convex/values'
import { brandedString } from 'convex-helpers/validators'
import { z } from 'zod'

export const vEmail = brandedString('Email')
export const vUserSubject = brandedString('UserSubject')
export const vSessionToken = brandedString('SessionToken')

export type Email = Infer<typeof vEmail>
export type UserSubject = Infer<typeof vUserSubject>
export type SessionToken = Infer<typeof vSessionToken>

const EmailSchema = z.string().trim().toLowerCase().pipe(z.email()).pipe(z.custom<Email>())
const UserSubjectSchema = z.string().min(1).pipe(z.custom<UserSubject>())
const SessionTokenSchema = z.string().min(1).pipe(z.custom<SessionToken>())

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

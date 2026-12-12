import { ConvexError } from 'convex/values'
import { emailOf, type Email } from './brand'
import { convexEnv } from './env'

export const EMAIL_VERIFIED_CLAIM = 'email_verified'

export type IdentityClaims = Readonly<{
  email?: unknown
  emailVerified?: unknown
  [EMAIL_VERIFIED_CLAIM]?: unknown
}>

function isVerified(identity: IdentityClaims): boolean {
  return identity.emailVerified === true || identity[EMAIL_VERIFIED_CLAIM] === true
}

export function isAllowedAccount(sessionEmail: unknown, allowed: Email | undefined): boolean {
  if (allowed === undefined) return false
  return emailOf(sessionEmail) === allowed
}

export function isAllowedIdentity(identity: IdentityClaims, allowed: Email | undefined): boolean {
  return isVerified(identity) && isAllowedAccount(identity.email, allowed)
}

export function requireAllowedAccount(identity: IdentityClaims): void {
  if (!isAllowedIdentity(identity, convexEnv().allowedEmail)) {
    throw new ConvexError({ code: 'FORBIDDEN' })
  }
}

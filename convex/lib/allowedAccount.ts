import { ConvexError } from 'convex/values'
import { emailOf, type Email } from './brand'
import { convexEnv } from './env'

export type IdentityClaims = Readonly<{ email?: unknown; emailVerified?: unknown }>

export function isAllowedAccount(sessionEmail: unknown, allowed: Email | undefined): boolean {
  if (allowed === undefined) return false
  return emailOf(sessionEmail) === allowed
}

export function isAllowedIdentity(identity: IdentityClaims, allowed: Email | undefined): boolean {
  return identity.emailVerified === true && isAllowedAccount(identity.email, allowed)
}

export function requireAllowedAccount(identity: IdentityClaims): void {
  if (!isAllowedIdentity(identity, convexEnv().allowedEmail)) {
    throw new ConvexError({ code: 'FORBIDDEN' })
  }
}

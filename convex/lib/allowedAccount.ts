import { ConvexError } from 'convex/values'
import { emailOf, type Email } from './brand'
import { convexEnv } from './env'

export function isAllowedAccount(sessionEmail: unknown, allowed: Email | undefined): boolean {
  if (allowed === undefined) return false
  return emailOf(sessionEmail) === allowed
}

export function requireAllowedAccount(identity: { email?: unknown }): void {
  if (!isAllowedAccount(identity.email, convexEnv().allowedEmail)) {
    throw new ConvexError({ code: 'FORBIDDEN' })
  }
}

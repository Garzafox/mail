import { type Email, emailOf } from '../lib/brand'

export const GOOGLE_PROVIDER = 'google'

export type SignInAction = 'create-user' | 'link-account' | 'sign-in'

export type RefusalReason =
  | 'not_configured'
  | 'wrong_provider'
  | 'bad_profile'
  | 'email_not_allowed'
  | 'email_unverified'
  | 'sub_mismatch'

export type SignInInput = Readonly<{
  action: SignInAction
  providerId: string
  profile: Readonly<Record<string, unknown>> | undefined
  allowedEmail: Email | undefined
  pinnedSubs: readonly string[]
}>

export type SignInDecision =
  Readonly<{ ok: true; sub: string }> | Readonly<{ ok: false; reason: RefusalReason }>

type GoogleClaims = Readonly<{ email: Email; emailVerified: boolean; sub: string }>

function refuse(reason: RefusalReason): SignInDecision {
  return { ok: false, reason }
}

function googleClaimsOf(profile: SignInInput['profile']): GoogleClaims | null {
  if (!profile) return null
  const email = emailOf(profile['email'])
  const sub = profile['sub']
  if (email === null || typeof sub !== 'string' || sub === '') return null
  const verified = profile['email_verified']
  return { email, sub, emailVerified: verified === true || verified === 'true' }
}

function subMatchesPin(action: SignInAction, sub: string, pinnedSubs: readonly string[]) {
  if (pinnedSubs.length === 0) return action === 'create-user'
  return action === 'sign-in' && pinnedSubs.length === 1 && pinnedSubs[0] === sub
}

export function decideSignIn(input: SignInInput): SignInDecision {
  if (input.allowedEmail === undefined) return refuse('not_configured')
  if (input.providerId !== GOOGLE_PROVIDER) return refuse('wrong_provider')
  const claims = googleClaimsOf(input.profile)
  if (claims === null) return refuse('bad_profile')
  if (claims.email !== input.allowedEmail) return refuse('email_not_allowed')
  if (!claims.emailVerified) return refuse('email_unverified')
  if (!subMatchesPin(input.action, claims.sub, input.pinnedSubs)) return refuse('sub_mismatch')
  return { ok: true, sub: claims.sub }
}

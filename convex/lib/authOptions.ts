import type { BetterAuthOptions, BetterAuthRateLimitStorage } from 'better-auth'
import { bucketOf } from '../rules/authRateLimit'
import { decideSignIn, GOOGLE_PROVIDER, type SignInAction } from '../rules/signIn'
import type { ConvexEnv } from './env'
import { fakeLoginPlugins } from './fakeLogin'
import { HOUR_MS } from './time'
import { scrub, type Sink, withWideEvent } from './wideEvent'

const SECONDS_PER_DAY = (24 * HOUR_MS) / 1000

export const SESSION_SECONDS = 7 * SECONDS_PER_DAY
export const SESSION_UPDATE_SECONDS = SECONDS_PER_DAY
export const GOOGLE_SCOPES = ['openid', 'email', 'profile'] as const
export const COOKIE_PREFIX = '__Host-mail'
export const REFUSAL_CODE = 'access_denied'
export const SIGN_IN_LIMIT = { window: 60, max: 5 } as const
export const DEFAULT_LIMIT = { window: 10, max: 100 } as const
export const SIGN_IN_PATHS = ['/sign-in/*', '/callback/*'] as const
const PIN_LOOKUP_LIMIT = 2

export class AuthConfigError extends Error {
  constructor() {
    super('BETTER_AUTH_SECRET_MISSING')
    this.name = 'AuthConfigError'
  }
}

export type AuthOptionsInput = Readonly<{
  env: ConvexEnv
  rateLimitStorage: BetterAuthRateLimitStorage
  sink?: Sink
}>

type Adapter = Readonly<{
  findMany: (query: {
    model: string
    where: { field: string; value: string }[]
    limit: number
  }) => Promise<unknown[]>
}>

type ValidateUserInfo = NonNullable<NonNullable<BetterAuthOptions['user']>['validateUserInfo']>

function accountIdOf(row: unknown): string | null {
  if (typeof row !== 'object' || row === null || !('accountId' in row)) return null
  return typeof row.accountId === 'string' ? row.accountId : null
}

export async function pinnedGoogleSubs(adapter: Adapter): Promise<string[]> {
  const rows = await adapter.findMany({
    model: 'account',
    where: [{ field: 'providerId', value: GOOGLE_PROVIDER }],
    limit: PIN_LOOKUP_LIMIT,
  })
  return rows.map(accountIdOf).filter((sub): sub is string => sub !== null)
}

function signInGate(env: ConvexEnv, sink: Sink | undefined): ValidateUserInfo {
  return ({ source }, context) =>
    withWideEvent(
      { kind: 'http', name: 'auth:sign_in_check', ...(sink ? { sink } : {}) },
      async (event) => {
        const action: SignInAction = source.action
        const decision = decideSignIn({
          action,
          providerId: source.oauth?.providerId ?? source.method,
          profile: source.oauth?.profile,
          allowedEmail: env.allowedEmail,
          pinnedSubs: await pinnedGoogleSubs(context.context.adapter),
        })
        event.add({ action, accepted: decision.ok, reason: decision.ok ? null : decision.reason })
        return decision.ok ? undefined : { error: REFUSAL_CODE }
      },
    )
}

function googleProvider(env: ConvexEnv): BetterAuthOptions['socialProviders'] {
  const clientId = env.secrets.GOOGLE_CLIENT_ID
  const clientSecret = env.secrets.GOOGLE_CLIENT_SECRET
  if (clientId === undefined || clientSecret === undefined) return {}
  return {
    google: {
      clientId,
      clientSecret,
      disableDefaultScope: true,
      scope: [...GOOGLE_SCOPES],
      includeGrantedScopes: false,
      disableIdTokenSignIn: true,
      prompt: 'select_account',
    },
  }
}

function authLogger(sink: Sink | undefined) {
  const write =
    sink ??
    ((line: string) => {
      console.log(line)
    })
  return {
    level: 'warn',
    log: (level: string, message: string) => {
      write(JSON.stringify({ better_auth: level, message: scrub(message) }))
    },
  } satisfies BetterAuthOptions['logger']
}

function sharedBuckets(storage: BetterAuthRateLimitStorage): BetterAuthRateLimitStorage {
  return { consume: (key, rule) => storage.consume(bucketOf(key), rule) }
}

function requiredSecret(value: string | undefined): string {
  if (value === undefined) throw new AuthConfigError()
  return value
}

export function buildAuthOptions(input: AuthOptionsInput) {
  const { env, sink } = input
  const secret = requiredSecret(env.secrets.BETTER_AUTH_SECRET)
  return {
    appName: 'Mail',
    baseURL: env.siteUrl,
    secret,
    trustedOrigins: [env.siteUrl],
    socialProviders: googleProvider(env),
    emailAndPassword: { enabled: false },
    account: { accountLinking: { enabled: false } },
    session: { expiresIn: SESSION_SECONDS, updateAge: SESSION_UPDATE_SECONDS },
    user: { validateUserInfo: signInGate(env, sink) },
    rateLimit: {
      enabled: true,
      ...DEFAULT_LIMIT,
      customRules: Object.fromEntries(SIGN_IN_PATHS.map((path) => [path, SIGN_IN_LIMIT])),
      customStorage: sharedBuckets(input.rateLimitStorage),
    },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: false,
      defaultCookieAttributes: { secure: true, httpOnly: true, sameSite: 'lax', path: '/' },
      disableCSRFCheck: false,
      disableOriginCheck: false,
    },
    logger: authLogger(sink),
    telemetry: { enabled: false },
    plugins: fakeLoginPlugins(env),
  } satisfies BetterAuthOptions
}

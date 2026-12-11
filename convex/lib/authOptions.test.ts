import type { BetterAuthRateLimitStorage } from 'better-auth'
import { memoryAdapter } from 'better-auth/adapters/memory'
import { betterAuth } from 'better-auth/minimal'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { consumeWindow, type RateWindow } from '../rules/authRateLimit'
import {
  AuthConfigError,
  buildAuthOptions,
  pinnedGoogleSubs,
  SESSION_SECONDS,
  SESSION_UPDATE_SECONDS,
} from './authOptions'
import { parseConvexEnv } from './env'
import { nowMs } from './time'

const SITE = 'https://mail.example.test'
const OWNER = 'owner@example.test'
const SUB = '1000000000000000000001'
const OTHER_SUB = '2000000000000000000002'
const SECRET = crypto.randomUUID() + crypto.randomUUID()

type Claims = Record<string, unknown>

const env = (overrides: Record<string, string> = {}) =>
  parseConvexEnv({
    SITE_URL: SITE,
    ALLOWED_EMAIL: OWNER,
    GOOGLE_CLIENT_ID: 'test-client.apps.example.test',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    BETTER_AUTH_SECRET: SECRET,
    ...overrides,
  })

function memoryStorage(): BetterAuthRateLimitStorage & { keys: string[] } {
  const rows = new Map<string, RateWindow>()
  const keys: string[] = []
  return {
    keys,
    consume: (key, rule) => {
      keys.push(key)
      const decision = consumeWindow(rows.get(key) ?? null, rule, 0)
      if (!decision.allowed) return Promise.resolve(decision)
      rows.set(key, decision.next)
      return Promise.resolve({ allowed: true, retryAfter: null })
    },
  }
}

function makeAuth(overrides: Record<string, string> = {}, storage = memoryStorage()) {
  const lines: string[] = []
  const db: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
  }
  const options = buildAuthOptions({
    env: env(overrides),
    rateLimitStorage: storage,
    sink: (line) => lines.push(line),
  })
  const auth = betterAuth({ ...options, database: memoryAdapter(db) })
  return { auth, db, lines }
}

const base64url = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '')

function idToken(claims: Claims): string {
  return `${base64url({ alg: 'RS256', kid: 'test' })}.${base64url(claims)}.c2ln`
}

function googleClaims(overrides: Claims = {}): Claims {
  return {
    iss: 'https://accounts.google.com',
    aud: 'test-client.apps.example.test',
    sub: SUB,
    email: OWNER,
    email_verified: true,
    name: 'Test Owner',
    ...overrides,
  }
}

function stubGoogle(claims: Claims) {
  const fetchMock = vi.fn((input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.startsWith('https://oauth2.googleapis.com/token')) {
      return Promise.resolve(new Response('unexpected', { status: 500 }))
    }
    const body = { access_token: 'test-access', id_token: idToken(claims), expires_in: 3600 }
    return Promise.resolve(Response.json(body))
  })
  vi.stubGlobal('fetch', fetchMock)
}

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(';')[0] ?? '')
    .filter((pair) => !pair.endsWith('='))
    .join('; ')

async function startSignIn(auth: ReturnType<typeof makeAuth>['auth']) {
  const response = await auth.handler(
    new Request(`${SITE}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: SITE },
      body: JSON.stringify({
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: '/sign-in',
      }),
    }),
  )
  const body: unknown = await response.json()
  const url = typeof body === 'object' && body !== null && 'url' in body ? String(body.url) : ''
  return { response, url: new URL(url), cookies: cookiesOf(response) }
}

async function signIn(made: ReturnType<typeof makeAuth>, claims: Claims) {
  const start = await startSignIn(made.auth)
  stubGoogle(claims)
  const state = start.url.searchParams.get('state') ?? ''
  return made.auth.handler(
    new Request(`${SITE}/api/auth/callback/google?code=test-code&state=${state}`, {
      headers: { cookie: start.cookies },
    }),
  )
}

const sessionCookie = (response: Response) =>
  response.headers.getSetCookie().find((line) => line.startsWith('__Host-mail.session_token='))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the Google sign-in request', () => {
  it('asks Google for openid, email and profile only', async () => {
    const { url } = await startSignIn(makeAuth().auth)
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url.searchParams.get('scope')?.split(' ').sort()).toEqual(['email', 'openid', 'profile'])
    expect(url.searchParams.get('include_granted_scopes')).toBeNull()
    expect(url.searchParams.get('redirect_uri')).toBe(`${SITE}/api/auth/callback/google`)
  })

  it('refuses a sign-in request from another origin', async () => {
    const response = await makeAuth().auth.handler(
      new Request(`${SITE}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil.example.test',
          cookie: '__Host-mail.session_token=x',
        },
        body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
      }),
    )
    expect(response.status).toBe(403)
  })

  it('refuses a callback URL on another origin', async () => {
    const response = await makeAuth().auth.handler(
      new Request(`${SITE}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: SITE },
        body: JSON.stringify({ provider: 'google', callbackURL: 'https://evil.example.test/' }),
      }),
    )
    expect(response.status).toBe(403)
  })

  it('has no Google provider without the client values', async () => {
    const made = makeAuth({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })
    const response = await made.auth.handler(
      new Request(`${SITE}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: SITE },
        body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
      }),
    )
    expect(response.status).toBe(404)
  })

  it('has no email and password sign-in', async () => {
    const response = await makeAuth().auth.handler(
      new Request(`${SITE}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: SITE },
        body: JSON.stringify({ email: OWNER, password: 'test-password-1234', name: 'x' }),
      }),
    )
    expect(response.status).toBeGreaterThanOrEqual(400)
  })
})

describe('the Google callback', () => {
  it('accepts the allowed account and pins its sub', async () => {
    const made = makeAuth()
    const response = await signIn(made, googleClaims())
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('/')
    expect(made.db['account']?.map((row) => row['accountId'])).toEqual([SUB])
  })

  it('sets a __Host- session cookie that is HttpOnly, Secure and SameSite=Lax for 7 days', async () => {
    const cookie = sessionCookie(await signIn(makeAuth(), googleClaims())) ?? ''
    expect(cookie).toMatch(/^__Host-mail\.session_token=/)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/')
    expect(cookie).not.toContain('Domain=')
    expect(cookie).toContain(`Max-Age=${String(SESSION_SECONDS)}`)
  })

  it.each([
    ['a wrong address', googleClaims({ email: 'other@example.test' })],
    ['an unverified address', googleClaims({ email_verified: false })],
  ])('refuses %s with a generic error and no session', async (_name, claims) => {
    const made = makeAuth()
    const response = await signIn(made, claims)
    const location = response.headers.get('location') ?? ''
    expect(location).toMatch(/^\/sign-in\?error=access_denied/)
    expect(location).not.toContain('example.test')
    expect(sessionCookie(response)).toBeUndefined()
    expect(made.db['user']).toEqual([])
  })

  it('refuses a wrong sub after the pin', async () => {
    const made = makeAuth()
    await signIn(made, googleClaims())
    const response = await signIn(made, googleClaims({ sub: OTHER_SUB }))
    expect(sessionCookie(response)).toBeUndefined()
    expect(response.headers.get('location')).toMatch(/^\/sign-in\?error=/)
    expect(made.db['account']?.map((row) => row['accountId'])).toEqual([SUB])
  })

  it('accepts the pinned sub again', async () => {
    const made = makeAuth()
    await signIn(made, googleClaims())
    const response = await signIn(made, googleClaims())
    expect(sessionCookie(response)).toBeDefined()
  })

  it('refuses everyone when no allowed address is set', async () => {
    const made = makeAuth({ ALLOWED_EMAIL: '' })
    expect(sessionCookie(await signIn(made, googleClaims()))).toBeUndefined()
  })

  it('logs the reason code and never an address', async () => {
    const made = makeAuth()
    await signIn(made, googleClaims({ email: 'intruder@example.test' }))
    const text = made.lines.join('\n')
    expect(text).toContain('email_not_allowed')
    expect(text).not.toMatch(/@/)
  })
})

describe('the session', () => {
  it('lasts 7 days and renews each day', async () => {
    const made = makeAuth()
    const response = await signIn(made, googleClaims())
    const cookie = (sessionCookie(response) ?? '').split(';')[0] ?? ''
    const expiryOf = () => {
      const value = made.db['session']?.[0]?.['expiresAt']
      return value instanceof Object && 'getTime' in value ? Number(value.valueOf()) : 0
    }
    const first = expiryOf()
    expect(first).toBeGreaterThan(0)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(nowMs() + (SESSION_UPDATE_SECONDS + 60) * 1000)
    const renewed = await made.auth.handler(
      new Request(`${SITE}/api/auth/get-session`, { headers: { cookie } }),
    )
    expect(renewed.status).toBe(200)
    expect(sessionCookie(renewed)).toContain(`Max-Age=${String(SESSION_SECONDS)}`)
    expect(expiryOf() - first).toBeGreaterThanOrEqual(SESSION_UPDATE_SECONDS * 1000)
  })
})

describe('the sign-in rate limit', () => {
  it('allows 5 sign-in attempts each minute for all callers', async () => {
    const storage = memoryStorage()
    const { auth } = makeAuth({}, storage)
    const statuses: number[] = []
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await auth.handler(
        new Request(`${SITE}/api/auth/sign-in/social`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: SITE,
            'x-forwarded-for': `203.0.113.${String(attempt)}`,
          },
          body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
        }),
      )
      statuses.push(response.status)
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429])
    expect(new Set(storage.keys)).toEqual(new Set(['/sign-in/social']))
  })
})

describe('buildAuthOptions', () => {
  it('refuses to start without BETTER_AUTH_SECRET', () => {
    expect(() =>
      buildAuthOptions({
        env: env({ BETTER_AUTH_SECRET: '' }),
        rateLimitStorage: memoryStorage(),
      }),
    ).toThrow(AuthConfigError)
  })

  it('trusts the site origin only', () => {
    const options = buildAuthOptions({ env: env(), rateLimitStorage: memoryStorage() })
    expect(options.trustedOrigins).toEqual([SITE])
    expect(options.baseURL).toBe(SITE)
  })

  it('trusts the production origin by default', () => {
    const options = buildAuthOptions({
      env: parseConvexEnv({ BETTER_AUTH_SECRET: SECRET }),
      rateLimitStorage: memoryStorage(),
    })
    expect(options.trustedOrigins).toEqual(['https://mail.gggfox.com'])
  })

  it('writes Better Auth logs without an address', () => {
    const lines: string[] = []
    const options = buildAuthOptions({
      env: env(),
      rateLimitStorage: memoryStorage(),
      sink: (line) => lines.push(line),
    })
    options.logger.log('error', `user ${OWNER} failed`)
    expect(lines.join('')).not.toContain('@')
  })
})

describe('pinnedGoogleSubs', () => {
  it('reads the account ids of Google accounts', async () => {
    const adapter = {
      findMany: vi.fn(() =>
        Promise.resolve([{ accountId: SUB }, { other: 1 }, { accountId: 7 }, null]),
      ),
    }
    expect(await pinnedGoogleSubs(adapter)).toEqual([SUB])
    expect(adapter.findMany).toHaveBeenCalledWith({
      model: 'account',
      where: [{ field: 'providerId', value: 'google' }],
      limit: 2,
    })
  })
})

describe('the sign-in check without a sink', () => {
  it('refuses a source that is not Google and writes to the console', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const options = buildAuthOptions({ env: env(), rateLimitStorage: memoryStorage() })
    const context = { context: { adapter: { findMany: () => Promise.resolve([]) } } }
    const result: unknown = await Reflect.apply(options.user.validateUserInfo, undefined, [
      { user: {}, source: { action: 'create-user', method: 'email-password' } },
      context,
    ])
    expect(result).toEqual({ error: 'access_denied' })
    options.logger.log('warn', 'plain')
    expect(log.mock.calls.map(([line]) => String(line)).join('\n')).toContain('wrong_provider')
    log.mockRestore()
  })
})

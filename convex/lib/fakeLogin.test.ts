import type { BetterAuthRateLimitStorage } from 'better-auth'
import { memoryAdapter } from 'better-auth/adapters/memory'
import { betterAuth } from 'better-auth/minimal'
import { describe, expect, it } from 'vitest'
import { AuthConfigError, buildAuthOptions } from './authOptions'
import { parseConvexEnv } from './env'
import { FAKE_LOGIN_NAME, FakeLoginConfigError, fakeLoginEnabled } from './fakeLogin'

const SITE = 'http://localhost:4173'
const OWNER = 'owner@example.test'
const SECRET = crypto.randomUUID() + crypto.randomUUID()

const storage: BetterAuthRateLimitStorage = {
  consume: () => Promise.resolve({ allowed: true, retryAfter: null }),
}

const env = (overrides: Record<string, string> = {}) =>
  parseConvexEnv({
    APP_ENV: 'ci',
    SITE_URL: SITE,
    ALLOWED_EMAIL: OWNER,
    BETTER_AUTH_SECRET: SECRET,
    E2E_FAKE_LOGIN: '1',
    ...overrides,
  })

function makeAuth(overrides: Record<string, string> = {}) {
  const db: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
  }
  const options = buildAuthOptions({
    env: env(overrides),
    rateLimitStorage: storage,
    sink: () => undefined,
  })
  return { auth: betterAuth({ ...options, database: memoryAdapter(db) }), db }
}

function fakeLogin(auth: ReturnType<typeof makeAuth>['auth']) {
  return auth.handler(
    new Request(`${SITE}/api/auth/fake-login`, {
      method: 'POST',
      headers: { origin: SITE, 'content-type': 'application/json' },
      body: '{}',
    }),
  )
}

describe('fake login', () => {
  it('signs in the allowed account with a verified address and a session cookie', async () => {
    const { auth, db } = makeAuth()
    const response = await fakeLogin(auth)
    expect(response.status).toBe(200)
    expect(response.headers.getSetCookie().join(';')).toContain('__Host-mail.session_token=')
    expect(db['user']).toEqual([
      expect.objectContaining({ email: OWNER, emailVerified: true, name: FAKE_LOGIN_NAME }),
    ])
    expect(db['account']).toEqual([])
  })

  it('uses the same user on the next sign-in', async () => {
    const { auth, db } = makeAuth()
    await fakeLogin(auth)
    await fakeLogin(auth)
    expect(db['user']).toHaveLength(1)
    expect(db['session']).toHaveLength(2)
  })

  it('has no route when the variable is not set', async () => {
    const { auth, db } = makeAuth({ E2E_FAKE_LOGIN: '' })
    const response = await fakeLogin(auth)
    expect(response.status).toBe(404)
    expect(db['user']).toEqual([])
  })

  it('stops the auth setup when the variable is set on staging or production', () => {
    for (const overrides of [
      { APP_ENV: 'production' },
      { APP_ENV: 'staging' },
      { APP_ENV: '' },
      { SITE_URL: 'https://mail.gggfox.com' },
      { SITE_URL: 'https://staging.mail.gggfox.com' },
    ]) {
      expect(() => makeAuth(overrides)).toThrow(FakeLoginConfigError)
    }
  })

  it('accepts only the value 1', () => {
    expect(() => env({ E2E_FAKE_LOGIN: 'true' })).toThrow(/E2E_FAKE_LOGIN/)
    expect(fakeLoginEnabled(env())).toBe(true)
    expect(fakeLoginEnabled(env({ E2E_FAKE_LOGIN: '' }))).toBe(false)
  })

  it('still needs the auth secret', () => {
    expect(() => makeAuth({ BETTER_AUTH_SECRET: '' })).toThrow(AuthConfigError)
  })
})

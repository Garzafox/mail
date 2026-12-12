import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CONVEX_ENV_NAMES,
  CONVEX_SECRET_NAMES,
  ConvexEnvError,
  convexEnv,
  parseConvexEnv,
  PRODUCTION_ORIGIN,
} from './env'

describe('convex env', () => {
  it('returns empty values for an empty source', () => {
    expect(parseConvexEnv({})).toEqual({
      appEnv: undefined,
      siteUrl: 'https://mail.gggfox.com',
      allowedEmail: undefined,
      fakeLogin: false,
      secrets: {},
      flags: {},
    })
  })

  it('defaults the site origin to the production origin', () => {
    expect(parseConvexEnv({}).siteUrl).toBe(PRODUCTION_ORIGIN)
  })

  it('keeps only the origin of SITE_URL', () => {
    expect(parseConvexEnv({ SITE_URL: 'http://localhost:5173/path?x=1' }).siteUrl).toBe(
      'http://localhost:5173',
    )
  })

  it('refuses a SITE_URL that is not http or https', () => {
    expect(() => parseConvexEnv({ SITE_URL: 'javascript:alert(1)' })).toThrow(ConvexEnvError)
    expect(() => parseConvexEnv({ SITE_URL: 'not a url' })).toThrow(ConvexEnvError)
  })

  it('reads the app env', () => {
    expect(parseConvexEnv({ APP_ENV: 'staging' }).appEnv).toBe('staging')
  })

  it('keeps only flag variables', () => {
    const env = parseConvexEnv({
      FLAG_KILL_HELLO_READ_FROM_DB: '1',
      FLAG_SET_HELLO_READ_FROM_DB: 'false',
      OTHER_SECRET: 'x',
      FLAG_unknown: 'y',
    })
    expect(env.flags).toEqual({
      FLAG_KILL_HELLO_READ_FROM_DB: '1',
      FLAG_SET_HELLO_READ_FROM_DB: 'false',
    })
  })

  it('reads the fake login switch only from the value 1', () => {
    expect(parseConvexEnv({ E2E_FAKE_LOGIN: '1' }).fakeLogin).toBe(true)
    expect(parseConvexEnv({ E2E_FAKE_LOGIN: '' }).fakeLogin).toBe(false)
    expect(() => parseConvexEnv({ E2E_FAKE_LOGIN: 'yes' })).toThrow(/E2E_FAKE_LOGIN/)
  })

  it('treats an empty value as missing', () => {
    expect(parseConvexEnv({ APP_ENV: '' }).appEnv).toBeUndefined()
  })

  it('freezes the result and the flags', () => {
    const env = parseConvexEnv({})
    expect(Object.isFrozen(env)).toBe(true)
    expect(Object.isFrozen(env.flags)).toBe(true)
  })

  it('throws one error that names the bad variable and not its value', () => {
    expect(() => parseConvexEnv({ APP_ENV: 'secret-value-123' })).toThrow(ConvexEnvError)
    expect(() => parseConvexEnv({ APP_ENV: 'secret-value-123' })).toThrow(/APP_ENV/)
    expect(() => parseConvexEnv({ APP_ENV: 'secret-value-123' })).not.toThrow(/secret-value-123/)
  })

  it('reads the allowed account as a lower-case email', () => {
    expect(parseConvexEnv({ ALLOWED_EMAIL: ' Owner@Example.TEST ' }).allowedEmail).toBe(
      'owner@example.test',
    )
  })

  it('refuses an allowed account that is not an email, and hides the value', () => {
    expect(() => parseConvexEnv({ ALLOWED_EMAIL: 'not-an-address' })).toThrow(/ALLOWED_EMAIL/)
    expect(() => parseConvexEnv({ ALLOWED_EMAIL: 'not-an-address' })).not.toThrow(/not-an-address/)
  })

  it('reads the sender address as a lower-case email and refuses a bad one', () => {
    expect(parseConvexEnv({ MAIL_FROM: ' Mail@Example.TEST ' }).mailFrom).toBe('mail@example.test')
    expect(parseConvexEnv({}).mailFrom).toBeUndefined()
    expect(() => parseConvexEnv({ MAIL_FROM: 'nope' })).toThrow(/MAIL_FROM/)
  })

  it('reads each secret by name and freezes them', () => {
    const env = parseConvexEnv({
      GOOGLE_CLIENT_ID: 'example-client-id',
      RESEND_WEBHOOK_SECRET: 'example-webhook-secret',
    })
    expect(env.secrets).toEqual({
      GOOGLE_CLIENT_ID: 'example-client-id',
      RESEND_WEBHOOK_SECRET: 'example-webhook-secret',
    })
    expect(Object.isFrozen(env.secrets)).toBe(true)
  })

  it('lists each name once and each secret as an env name', () => {
    expect(new Set(CONVEX_ENV_NAMES).size).toBe(CONVEX_ENV_NAMES.length)
    expect(CONVEX_ENV_NAMES).toEqual(expect.arrayContaining([...CONVEX_SECRET_NAMES]))
    expect(CONVEX_SECRET_NAMES).toContain('ALLOWED_EMAIL')
  })

  it('reads the live environment at call time', () => {
    expect(convexEnv().flags).toBeTypeOf('object')
  })
})

describe('convex env on the Convex V8 runtime', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubV8Env(values: Readonly<Record<string, string>>) {
    const env = new Proxy(
      {},
      { get: (_, name) => (typeof name === 'string' ? values[name] : undefined) },
    )
    vi.stubGlobal('process', Object.create(process, { env: { value: env } }))
  }

  it('reads each variable by name from an env that has no own keys', () => {
    stubV8Env({
      APP_ENV: 'staging',
      ALLOWED_EMAIL: 'owner@example.test',
      BETTER_AUTH_SECRET: 'example-auth-secret',
      FLAG_KILL_HELLO_READ_FROM_DB: '1',
      OTHER: 'x',
    })
    expect(convexEnv()).toEqual({
      appEnv: 'staging',
      siteUrl: 'https://mail.gggfox.com',
      allowedEmail: 'owner@example.test',
      mailFrom: undefined,
      fakeLogin: false,
      secrets: { BETTER_AUTH_SECRET: 'example-auth-secret' },
      flags: { FLAG_KILL_HELLO_READ_FROM_DB: '1' },
    })
  })
})

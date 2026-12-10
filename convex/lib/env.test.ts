import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConvexEnvError, convexEnv, parseConvexEnv } from './env'

describe('convex env', () => {
  it('returns empty values for an empty source', () => {
    expect(parseConvexEnv({})).toEqual({ appEnv: undefined, flags: {} })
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
    stubV8Env({ APP_ENV: 'staging', FLAG_KILL_HELLO_READ_FROM_DB: '1', OTHER: 'x' })
    expect(convexEnv()).toEqual({
      appEnv: 'staging',
      flags: { FLAG_KILL_HELLO_READ_FROM_DB: '1' },
    })
  })
})

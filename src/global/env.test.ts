import { describe, expect, it } from 'vitest'
import { ClientEnvError, clientEnv, parseClientEnv } from './env.ts'

describe('client env', () => {
  it('reads the public variable', () => {
    expect(parseClientEnv({ VITE_CONVEX_URL: 'https://example.convex.cloud' })).toEqual({
      convexUrl: 'https://example.convex.cloud',
      gitSha: undefined,
    })
  })

  it('reads the build commit', () => {
    expect(parseClientEnv({ VITE_GIT_SHA: 'abc123' }).gitSha).toBe('abc123')
    expect(parseClientEnv({ VITE_GIT_SHA: '' }).gitSha).toBeUndefined()
  })

  it('treats a missing or empty variable as offline', () => {
    expect(parseClientEnv({}).convexUrl).toBeUndefined()
    expect(parseClientEnv({ VITE_CONVEX_URL: '' }).convexUrl).toBeUndefined()
  })

  it('rejects a bad URL with a message that lists the variable', () => {
    expect(() => parseClientEnv({ VITE_CONVEX_URL: 'nope' })).toThrow(ClientEnvError)
    expect(() => parseClientEnv({ VITE_CONVEX_URL: 'nope' })).toThrow(/VITE_CONVEX_URL/)
  })

  it('drops every variable that is not in the schema', () => {
    const env = parseClientEnv({ VITE_CONVEX_URL: 'https://a.convex.cloud', DB_SECRET: 'hunter2' })
    expect(JSON.stringify(env)).not.toContain('hunter2')
    expect(Object.keys(env)).toEqual(['convexUrl', 'gitSha'])
  })

  it('exports a frozen object', () => {
    expect(Object.isFrozen(clientEnv)).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { IMMUTABLE_CACHE, SECURITY_HEADERS, staticRouteRules } from '../server/headers.ts'
import { buildHealth } from '../server/health.ts'

describe('SECURITY_HEADERS', () => {
  it('sets every required header', () => {
    for (const name of [
      'strict-transport-security',
      'x-content-type-options',
      'referrer-policy',
      'permissions-policy',
      'cross-origin-opener-policy',
      'cross-origin-resource-policy',
    ]) {
      expect(SECURITY_HEADERS[name], name).toBeTruthy()
    }
    expect(SECURITY_HEADERS['x-content-type-options']).toBe('nosniff')
    expect(SECURITY_HEADERS['strict-transport-security']).toMatch(/max-age=\d{8,}/)
  })

  it('has only lower case names, as Nitro route rules need', () => {
    for (const name of Object.keys(SECURITY_HEADERS)) expect(name).toBe(name.toLowerCase())
  })
})

describe('staticRouteRules', () => {
  it('puts the security headers on every route', () => {
    expect(staticRouteRules()['/**']?.headers).toEqual(SECURITY_HEADERS)
  })

  it('makes built assets immutable and keeps the security headers on them', () => {
    expect(staticRouteRules()['/assets/**']?.headers).toEqual({
      ...SECURITY_HEADERS,
      'cache-control': IMMUTABLE_CACHE,
    })
  })

  it('does not set a CSP, because the CSP needs a nonce for each request', () => {
    for (const rule of Object.values(staticRouteRules())) {
      expect(Object.keys(rule.headers)).not.toContain('content-security-policy')
    }
  })
})

describe('buildHealth', () => {
  it('reports the commit and the environment', () => {
    expect(buildHealth({ appEnv: 'staging', sourceCommit: 'abc' })).toEqual({
      status: 'ok',
      sha: 'abc',
      env: 'staging',
    })
  })

  it('reports unknown when the build has no commit', () => {
    expect(buildHealth({ appEnv: 'ci', sourceCommit: undefined }).sha).toBe('unknown')
  })
})

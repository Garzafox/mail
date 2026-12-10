import { describe, expect, it } from 'vitest'
import { buildCsp, convexHost, securityHeaders } from '../server/headers.ts'

describe('convexHost', () => {
  it('accepts https URLs only', () => {
    expect(convexHost('https://a.convex.cloud')).toBe('a.convex.cloud')
    expect(convexHost('http://a.convex.cloud')).toBeNull()
    expect(convexHost('not a url')).toBeNull()
    expect(convexHost(undefined)).toBeNull()
  })
})

describe('buildCsp', () => {
  it('locks down by default', () => {
    const csp = buildCsp({})
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain('unsafe-eval')
  })

  it('allows only the Convex host for connections', () => {
    const csp = buildCsp({ VITE_CONVEX_URL: 'https://a.convex.cloud' })
    expect(csp).toContain("connect-src 'self' https://a.convex.cloud wss://a.convex.cloud")
  })
})

describe('securityHeaders', () => {
  it('sets every required header', () => {
    const headers = securityHeaders({})
    for (const name of [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Cross-Origin-Opener-Policy',
      'Cross-Origin-Resource-Policy',
    ]) {
      expect(headers[name], name).toBeTruthy()
    }
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Strict-Transport-Security']).toMatch(/max-age=\d{8,}/)
  })
})

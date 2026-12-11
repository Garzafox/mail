import { describe, expect, it } from 'vitest'
import { applySecurity, buildCsp, convexHost, generateNonce } from './security.ts'

const NONCE = 'dGVzdC1ub25jZS0xMjM0'

describe('convexHost', () => {
  it('accepts https URLs only', () => {
    expect(convexHost('https://a.convex.cloud')).toBe('a.convex.cloud')
    expect(convexHost('http://a.convex.cloud')).toBeNull()
    expect(convexHost('not a url')).toBeNull()
    expect(convexHost(undefined)).toBeNull()
  })
})

describe('generateNonce', () => {
  it('makes a new base64 value for each call', () => {
    const first = generateNonce()
    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/)
    expect(generateNonce()).not.toBe(first)
  })
})

describe('buildCsp', () => {
  it('locks down by default', () => {
    const csp = buildCsp(undefined, NONCE)
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain(`script-src 'self' 'nonce-${NONCE}'`)
    expect(csp).toContain("style-src 'self';")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain('unsafe-eval')
  })

  it('allows only the Convex host for connections', () => {
    const csp = buildCsp('https://a.convex.cloud', NONCE)
    expect(csp).toContain("connect-src 'self' https://a.convex.cloud wss://a.convex.cloud;")
  })

  it('ignores a Convex URL that is not https', () => {
    expect(buildCsp('http://a.convex.cloud', NONCE)).toContain("connect-src 'self';")
  })
})

describe('applySecurity', () => {
  it('sets a CSP that carries the nonce', () => {
    const response = new Response('x')
    applySecurity(response, undefined, NONCE)
    expect(response.headers.get('content-security-policy')).toContain(`'nonce-${NONCE}'`)
  })

  it('sets Cache-Control private, no-store unless the route set one', () => {
    const plain = new Response('x')
    applySecurity(plain, undefined, NONCE)
    expect(plain.headers.get('cache-control')).toBe('private, no-store')
    const own = new Response('x', { headers: { 'cache-control': 'no-cache' } })
    applySecurity(own, undefined, NONCE)
    expect(own.headers.get('cache-control')).toBe('no-cache')
  })
})

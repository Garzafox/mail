import { describe, expect, it } from 'vitest'
import { FRAME_CSS, FRAME_CSS_HASH } from './mailFrame.ts'
import {
  applySecurity,
  buildCsp,
  convexHost,
  generateNonce,
  localConvexOrigins,
} from './security.ts'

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

describe('localConvexOrigins', () => {
  it('allows plain http and ws only for a local backend', () => {
    expect(localConvexOrigins('http://127.0.0.1:3210', true)).toEqual([
      'http://127.0.0.1:3210',
      'ws://127.0.0.1:3210',
    ])
    expect(localConvexOrigins('http://localhost:3211', false)).toEqual(['http://localhost:3211'])
    expect(localConvexOrigins('http://a.convex.cloud', true)).toEqual([])
    expect(localConvexOrigins('https://localhost:3210', true)).toEqual([])
    expect(localConvexOrigins(undefined, true)).toEqual([])
  })

  it('puts a local backend in connect-src', () => {
    expect(buildCsp('http://127.0.0.1:3210', NONCE, 'http://127.0.0.1:3211')).toContain(
      "connect-src 'self' http://127.0.0.1:3210 ws://127.0.0.1:3210 http://127.0.0.1:3211;",
    )
  })
})

describe('buildCsp', () => {
  it('locks down by default', () => {
    const csp = buildCsp(undefined, NONCE)
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain(`script-src 'self' 'nonce-${NONCE}'`)
    expect(csp).toMatch(/style-src 'self' 'sha256-[A-Za-z0-9+/]{43}=';/)
    expect(csp).toContain("img-src 'self' data: https:;")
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

  it('adds the Convex site host for attachment downloads', () => {
    const csp = buildCsp('https://a.convex.cloud', NONCE, 'https://a.convex.site')
    expect(csp).toContain('wss://a.convex.cloud https://a.convex.site;')
  })

  it('ignores a Convex URL that is not https', () => {
    expect(buildCsp('http://a.convex.cloud', NONCE)).toContain("connect-src 'self';")
  })
})

describe('the frame stylesheet hash', () => {
  it('matches the stylesheet that the message frame inlines', async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(FRAME_CSS))
    const hash = btoa(String.fromCharCode(...new Uint8Array(digest)))
    expect(FRAME_CSS_HASH).toBe(`sha256-${hash}`)
  })
})

describe('applySecurity', () => {
  it('sets a CSP that carries the nonce', () => {
    const response = applySecurity(new Response('x'), undefined, NONCE)
    expect(response.headers.get('content-security-policy')).toContain(`'nonce-${NONCE}'`)
  })

  it('sets Cache-Control private, no-store unless the route set one', () => {
    const plain = applySecurity(new Response('x'), undefined, NONCE)
    expect(plain.headers.get('cache-control')).toBe('private, no-store')
    const own = applySecurity(
      new Response('x', { headers: { 'cache-control': 'no-cache' } }),
      undefined,
      NONCE,
    )
    expect(own.headers.get('cache-control')).toBe('no-cache')
  })

  it('secures a response with immutable headers, as fetch returns from the auth proxy', async () => {
    const proxied = Response.redirect('https://accounts.google.test/o', 302)
    const response = applySecurity(proxied, undefined, NONCE)
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('https://accounts.google.test/o')
    expect(response.headers.get('content-security-policy')).toContain(`'nonce-${NONCE}'`)
    expect(await applySecurity(new Response('body'), undefined, NONCE).text()).toBe('body')
  })
})

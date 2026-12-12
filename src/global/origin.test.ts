import { describe, expect, it } from 'vitest'
import { expectedOrigin, originAllowed, refusal } from './origin.ts'

const SITE = 'https://mail.example.test'

const request = (method: string, origin?: string, url = `${SITE}/_serverFn/x`) =>
  new Request(url, { method, headers: origin === undefined ? {} : { origin } })

describe('originAllowed', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('allows a %s request from any origin', (method) => {
    expect(originAllowed(request(method, 'https://evil.example.test'), SITE)).toBe(true)
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('allows a %s request from the site', (method) => {
    expect(originAllowed(request(method, SITE), SITE)).toBe(true)
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'refuses a %s request from another origin or with no origin',
    (method) => {
      expect(originAllowed(request(method, 'https://evil.example.test'), SITE)).toBe(false)
      expect(originAllowed(request(method, 'null'), SITE)).toBe(false)
      expect(originAllowed(request(method), SITE)).toBe(false)
    },
  )

  it('compares with the request origin when no site origin is set', () => {
    expect(
      originAllowed(request('POST', 'http://localhost:4173', 'http://localhost:4173/x'), undefined),
    ).toBe(true)
    expect(originAllowed(request('POST', SITE, 'http://localhost:4173/x'), undefined)).toBe(false)
  })
  it('uses the scheme that the TLS proxy forwards when no site origin is set', () => {
    const behindProxy = (origin: string, proto?: string) =>
      new Request('http://staging.mail.example.test/api/auth/sign-in/social', {
        method: 'POST',
        headers: { origin, ...(proto === undefined ? {} : { 'x-forwarded-proto': proto }) },
      })
    expect(
      originAllowed(behindProxy('https://staging.mail.example.test', 'https'), undefined),
    ).toBe(true)
    expect(
      originAllowed(behindProxy('https://staging.mail.example.test', 'https,http'), undefined),
    ).toBe(true)
    expect(originAllowed(behindProxy('http://staging.mail.example.test', 'https'), undefined)).toBe(
      false,
    )
    expect(originAllowed(behindProxy('https://evil.example.test', 'https'), undefined)).toBe(false)
    expect(originAllowed(behindProxy('https://staging.mail.example.test', 'ftp'), undefined)).toBe(
      false,
    )
    expect(originAllowed(behindProxy('https://staging.mail.example.test'), undefined)).toBe(false)
  })
})

describe('expectedOrigin', () => {
  it('prefers the site origin', () => {
    expect(expectedOrigin(new Request('http://internal:3000/x'), SITE)).toBe(SITE)
  })
})

describe('refusal', () => {
  it('is a 403 that no cache keeps', () => {
    const response = refusal()
    expect(response.status).toBe(403)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

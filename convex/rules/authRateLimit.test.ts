import { describe, expect, it } from 'vitest'
import { bucketOf, consumeWindow } from './authRateLimit'

const RULE = { window: 60, max: 5 }

describe('bucketOf', () => {
  it('drops the client address from the key', () => {
    expect(bucketOf('203.0.113.7|/sign-in/social')).toBe('/sign-in/social')
    expect(bucketOf('no-trusted-ip|/callback/google')).toBe('/callback/google')
  })

  it('gives one bucket to all callers of a path', () => {
    expect(bucketOf('203.0.113.7|/sign-in/social')).toBe(bucketOf('198.51.100.9|/sign-in/social'))
  })

  it('keeps a key without a separator', () => {
    expect(bucketOf('/get-session')).toBe('/get-session')
  })
})

describe('consumeWindow', () => {
  it('opens a window on the first request', () => {
    expect(consumeWindow(null, RULE, 1000)).toEqual({
      allowed: true,
      next: { count: 1, windowStart: 1000 },
    })
  })

  it('allows 5 attempts in one minute and refuses the 6th', () => {
    let row = null
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const decision = consumeWindow(row, RULE, 1000 + attempt)
      expect(decision.allowed).toBe(true)
      row = decision.allowed ? decision.next : row
    }
    expect(consumeWindow(row, RULE, 2000)).toEqual({ allowed: false, retryAfter: 60 })
  })

  it('tells when the window frees up', () => {
    expect(consumeWindow({ count: 5, windowStart: 0 }, RULE, 59_500)).toEqual({
      allowed: false,
      retryAfter: 1,
    })
  })

  it('starts a new window after one minute', () => {
    expect(consumeWindow({ count: 5, windowStart: 0 }, RULE, 60_000)).toEqual({
      allowed: true,
      next: { count: 1, windowStart: 60_000 },
    })
  })
})

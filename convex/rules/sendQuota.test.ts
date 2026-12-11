import { describe, expect, it } from 'vitest'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { DAY_MS } from '../lib/time'
import { consumeDay, consumeSend, utcDayStart } from './sendQuota'

const NOON = 20_000 * DAY_MS + DAY_MS / 2

describe('utcDayStart', () => {
  it('rounds down to midnight UTC', () => {
    expect(utcDayStart(NOON)).toBe(20_000 * DAY_MS)
    expect(utcDayStart(20_000 * DAY_MS)).toBe(20_000 * DAY_MS)
  })
})

describe('consumeDay', () => {
  it('allows the cap and refuses one more on the same UTC day', () => {
    const start = utcDayStart(NOON)
    expect(consumeDay({ count: 99, windowStart: start }, NOON, 100)).toEqual({
      allowed: true,
      next: { count: 100, windowStart: start },
    })
    expect(consumeDay({ count: 100, windowStart: start }, NOON, 100)).toEqual({
      allowed: false,
      retryAfter: DAY_MS / 2 / 1000,
    })
  })

  it('starts again on the next UTC day', () => {
    const yesterday = utcDayStart(NOON) - DAY_MS
    expect(consumeDay({ count: 100, windowStart: yesterday }, NOON, 100)).toEqual({
      allowed: true,
      next: { count: 1, windowStart: utcDayStart(NOON) },
    })
  })
})

describe('consumeSend', () => {
  it('checks the daily cap first', () => {
    const day = { count: MAIL_LIMITS.sendsPerDay, windowStart: utcDayStart(NOON) }
    const minute = { count: MAIL_LIMITS.sendsPerMinute, windowStart: NOON }
    expect(consumeSend({ day, minute }, NOON)).toMatchObject({ allowed: false, code: 'DAILY_CAP' })
  })

  it('refuses a burst over the minute limit', () => {
    const minute = { count: MAIL_LIMITS.sendsPerMinute, windowStart: NOON - 1000 }
    expect(consumeSend({ day: null, minute }, NOON)).toEqual({
      allowed: false,
      code: 'RATE_LIMIT',
      retryAfter: 59,
    })
  })

  it('counts one send in both windows', () => {
    expect(consumeSend({ day: null, minute: null }, NOON)).toEqual({
      allowed: true,
      day: { count: 1, windowStart: utcDayStart(NOON) },
      minute: { count: 1, windowStart: NOON },
    })
  })

  it('has explicit caps: 100 each day and 10 each minute', () => {
    expect(MAIL_LIMITS.sendsPerDay).toBe(100)
    expect(MAIL_LIMITS.sendsPerMinute).toBe(10)
  })
})

import { MAIL_LIMITS } from '../lib/mailLimits'
import { DAY_MS } from '../lib/time'
import { consumeWindow, type RateWindow } from './authRateLimit'

export const SEND_BUCKETS = {
  day: 'send:day',
  minute: 'send:minute',
  upload: 'upload:minute',
} as const

export type QuotaDecision =
  Readonly<{ allowed: true; next: RateWindow }> | Readonly<{ allowed: false; retryAfter: number }>

const SECONDS_PER_MINUTE = 60
const MS_PER_SECOND = 1000

export function utcDayStart(now: number): number {
  return now - (((now % DAY_MS) + DAY_MS) % DAY_MS)
}

export function consumeDay(row: RateWindow | null, now: number, max: number): QuotaDecision {
  const start = utcDayStart(now)
  const count = row !== null && row.windowStart === start ? row.count : 0
  if (count >= max) {
    return { allowed: false, retryAfter: Math.ceil((start + DAY_MS - now) / MS_PER_SECOND) }
  }
  return { allowed: true, next: { count: count + 1, windowStart: start } }
}

export function consumeMinute(row: RateWindow | null, now: number, max: number): QuotaDecision {
  return consumeWindow(row, { window: SECONDS_PER_MINUTE, max }, now)
}

export type SendQuotaRows = Readonly<{ day: RateWindow | null; minute: RateWindow | null }>

export type SendQuotaDecision =
  | Readonly<{ allowed: true; day: RateWindow; minute: RateWindow }>
  | Readonly<{ allowed: false; code: 'DAILY_CAP' | 'RATE_LIMIT'; retryAfter: number }>

export function consumeSend(rows: SendQuotaRows, now: number): SendQuotaDecision {
  const day = consumeDay(rows.day, now, MAIL_LIMITS.sendsPerDay)
  if (!day.allowed) return { allowed: false, code: 'DAILY_CAP', retryAfter: day.retryAfter }
  const minute = consumeMinute(rows.minute, now, MAIL_LIMITS.sendsPerMinute)
  if (!minute.allowed) return { allowed: false, code: 'RATE_LIMIT', retryAfter: minute.retryAfter }
  return { allowed: true, day: day.next, minute: minute.next }
}

import { Temporal } from 'temporal-polyfill'

export const MINUTE_MS = 60 * 1000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const MIN_YEAR = 100

export function nowMs(): number {
  return Date.now()
}

export function dateOf(ms: number): Date {
  return new Date(ms)
}

function instantOf(ms: number): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(Math.floor(ms))
}

export function plainDayOf(iso: string): Temporal.PlainDate | null {
  const text = iso.trim()
  const match = ISO_DAY.exec(text)
  if (!match) return null
  if (Number(match[1]) < MIN_YEAR) return null
  try {
    return Temporal.PlainDate.from(text, { overflow: 'reject' })
  } catch {
    return null
  }
}

export function isRealIsoDay(text: string): boolean {
  return ISO_DAY.test(text) && plainDayOf(text) !== null
}

export function dayOf(ms: number, zone = 'UTC'): Temporal.PlainDate {
  return instantOf(ms).toZonedDateTimeISO(zone).toPlainDate()
}

export function todayIso(zone = 'UTC', now: number = nowMs()): string {
  return dayOf(now, zone).toString()
}

export function utcIsoOf(ms: number): string {
  return instantOf(ms).toString({ fractionalSecondDigits: 3 })
}

export function msOfMoment(value: string | number): number {
  if (typeof value === 'number') return value
  try {
    return Temporal.Instant.from(value).epochMilliseconds
  } catch {
    return Number.NaN
  }
}

export function utcMonthsAfter(ms: number, months: number): number {
  return instantOf(ms).toZonedDateTimeISO('UTC').add({ months }).epochMilliseconds
}

export function dayStartMs(iso: string, zone = 'UTC'): number | null {
  const day = plainDayOf(iso)
  return day === null ? null : day.toZonedDateTime(zone).epochMilliseconds
}

export function shiftDayIso(iso: string, days: number): string {
  const day = plainDayOf(iso)
  return day === null ? 'NaN-NaN-NaN' : day.add({ days }).toString()
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = plainDayOf(fromIso)
  const to = plainDayOf(toIso)
  return from === null || to === null ? Number.NaN : from.until(to, { largestUnit: 'days' }).days
}

export function ageOn(birthIso: string, on: string): number {
  const birth = plainDayOf(birthIso)
  const day = plainDayOf(on)
  if (birth === null || day === null) return -1
  if (Temporal.PlainDate.compare(birth, day) > 0) return -1
  return birth.until(day, { largestUnit: 'years' }).years
}

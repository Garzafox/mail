import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ageOn,
  daysBetweenIso,
  dayOf,
  dayStartMs,
  DAY_MS,
  HOUR_MS,
  isRealIsoDay,
  MINUTE_MS,
  msOfMoment,
  dateOf,
  nowMs,
  plainDayOf,
  shiftDayIso,
  todayIso,
  utcIsoOf,
  utcMonthsAfter,
} from './time'

const NEW_YORK = 'America/New_York'
const NOON_UTC = 1_767_268_800_000

afterEach(() => {
  vi.useRealTimers()
})

describe('time constants', () => {
  it('builds each unit from the one before', () => {
    expect(HOUR_MS).toBe(60 * MINUTE_MS)
    expect(DAY_MS).toBe(24 * HOUR_MS)
  })
})

describe('nowMs', () => {
  it('follows the fake timers of Vitest', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOON_UTC)
    expect(nowMs()).toBe(NOON_UTC)
  })
})

describe('plainDayOf and isRealIsoDay', () => {
  it('parses a real day and trims it', () => {
    expect(plainDayOf(' 2024-02-29 ')?.toString()).toBe('2024-02-29')
    expect(isRealIsoDay('2024-02-29')).toBe(true)
  })

  it('rejects text that is not a day', () => {
    expect(plainDayOf('2024-2-9')).toBeNull()
    expect(plainDayOf('0099-01-01')).toBeNull()
    expect(plainDayOf('2023-02-29')).toBeNull()
    expect(isRealIsoDay('2023-02-29')).toBe(false)
    expect(isRealIsoDay(' 2024-02-29')).toBe(false)
  })
})

describe('dayOf and todayIso', () => {
  it('uses UTC by default', () => {
    expect(dayOf(NOON_UTC).toString()).toBe('2026-01-01')
    expect(todayIso('UTC', NOON_UTC)).toBe('2026-01-01')
  })

  it('uses the zone that the caller passes', () => {
    expect(todayIso(NEW_YORK, NOON_UTC - 10 * HOUR_MS)).toBe('2025-12-31')
    expect(todayIso('UTC', NOON_UTC - 10 * HOUR_MS)).toBe('2026-01-01')
  })

  it('reads the clock when the caller passes no time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOON_UTC)
    expect(todayIso()).toBe('2026-01-01')
  })

  it('rounds a fractional time down', () => {
    expect(dayOf(NOON_UTC + 0.9).toString()).toBe('2026-01-01')
  })
})

describe('utcIsoOf and msOfMoment', () => {
  it('writes an instant with milliseconds', () => {
    expect(utcIsoOf(NOON_UTC + 5)).toBe('2026-01-01T12:00:00.005Z')
  })

  it('reads a number, an ISO text and a bad text', () => {
    expect(msOfMoment(NOON_UTC)).toBe(NOON_UTC)
    expect(msOfMoment('2026-01-01T12:00:00Z')).toBe(NOON_UTC)
    expect(msOfMoment('not a moment')).toBeNaN()
  })
})

describe('utcMonthsAfter', () => {
  it('clamps to the last day of the target month', () => {
    const jan31 = msOfMoment('2025-01-31T00:00:00Z')
    expect(utcIsoOf(utcMonthsAfter(jan31, 1))).toBe('2025-02-28T00:00:00.000Z')
  })
})

describe('dayStartMs', () => {
  it('gives the start of a day in a zone', () => {
    expect(dayStartMs('2026-01-01')).toBe(NOON_UTC - 12 * HOUR_MS)
    expect(dayStartMs('2026-01-01', NEW_YORK)).toBe(NOON_UTC - 7 * HOUR_MS)
  })

  it('gives null for a bad day', () => {
    expect(dayStartMs('2026-13-01')).toBeNull()
  })
})

describe('shiftDayIso and daysBetweenIso', () => {
  it('moves across a month and a year', () => {
    expect(shiftDayIso('2025-12-31', 1)).toBe('2026-01-01')
    expect(shiftDayIso('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('marks a bad day', () => {
    expect(shiftDayIso('nope', 1)).toBe('NaN-NaN-NaN')
    expect(daysBetweenIso('nope', '2026-01-01')).toBeNaN()
    expect(daysBetweenIso('2026-01-01', 'nope')).toBeNaN()
  })

  it('counts days with a sign', () => {
    expect(daysBetweenIso('2026-01-01', '2026-03-01')).toBe(59)
    expect(daysBetweenIso('2026-03-01', '2026-01-01')).toBe(-59)
  })
})

describe('ageOn', () => {
  it('counts whole years', () => {
    expect(ageOn('2000-02-29', '2025-02-28')).toBe(24)
    expect(ageOn('2000-02-29', '2025-03-01')).toBe(25)
  })

  it('gives -1 for a bad day or a future birth', () => {
    expect(ageOn('nope', '2025-01-01')).toBe(-1)
    expect(ageOn('2000-01-01', 'nope')).toBe(-1)
    expect(ageOn('2030-01-01', '2025-01-01')).toBe(-1)
  })
})

describe('dateOf', () => {
  it('turns epoch milliseconds into a Date for a library that needs one', () => {
    expect(dateOf(NOON_UTC).getTime()).toBe(NOON_UTC)
  })
})

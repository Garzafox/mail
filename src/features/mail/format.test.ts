import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatBytes, formatFullDate, formatWhen, senderLabel } from './format.ts'

const NOW = 1796990400000

describe('formatWhen', () => {
  it('shows the time for today, the day for this year and the year for older mail', () => {
    expect(formatWhen(1796979900000, NOW, 'UTC')).toBe('9:05 AM')
    expect(formatWhen(1793696700000, NOW, 'UTC')).toBe('Nov 3')
    expect(formatWhen(1762160700000, NOW, 'UTC')).toBe('Nov 3, 2025')
  })

  it('uses the zone to decide what today is', () => {
    const late = 1797031800000
    expect(formatWhen(late, NOW, 'UTC')).toBe('11:30 PM')
    expect(formatWhen(late, NOW, 'Pacific/Auckland')).toBe('12:30 PM')
  })
})

const RealFormat = Intl.DateTimeFormat

function useWebKitGlue(): void {
  class WebKitFormat extends RealFormat {
    private readonly joinsWithAt: boolean
    private readonly real: Intl.DateTimeFormat

    constructor(locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
      super(locales, options)
      this.real = new RealFormat(locales, options)
      this.joinsWithAt =
        options?.timeStyle !== undefined ||
        (options?.hour !== undefined && options.year !== undefined)
    }

    override format = (value?: number): string => {
      const text = this.real.format(value)
      const spaced = text.replace(' PM', '\u202fPM')
      return this.joinsWithAt ? spaced.replace(/, (?=\d+:\d\d)/, ' at ') : spaced
    }
  }
  vi.stubGlobal('Intl', { ...Intl, DateTimeFormat: WebKitFormat })
}

describe('formatFullDate and formatBytes', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  it('formats a full date', () => {
    expect(formatFullDate(NOW, 'UTC')).toBe('Dec 11, 2026, 12:00 PM')
  })
  it('gives the same text when the engine joins the date and the time with "at"', () => {
    useWebKitGlue()
    expect(formatFullDate(NOW, 'UTC')).toBe('Dec 11, 2026, 12:00 PM')
  })
  it('formats sizes', () => {
    expect(formatBytes(12)).toBe('12 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})

describe('senderLabel', () => {
  const base = { from: 'a@example.test', to: ['b@example.test'], fromName: undefined }
  it('shows the name or the address of an inbound sender', () => {
    expect(senderLabel({ ...base, direction: 'inbound', fromName: 'Ada' })).toBe('Ada')
    expect(senderLabel({ ...base, direction: 'inbound' })).toBe('a@example.test')
  })
  it('shows the recipients of a sent message', () => {
    expect(senderLabel({ ...base, direction: 'outbound' })).toBe('To b@example.test')
    expect(
      senderLabel({ ...base, direction: 'outbound', to: ['b@example.test', 'c@example.test'] }),
    ).toBe('To b@example.test and 1 more')
    expect(senderLabel({ ...base, direction: 'outbound', to: [] })).toBe('No recipient')
  })
})

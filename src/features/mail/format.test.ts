import { describe, expect, it } from 'vitest'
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

describe('formatFullDate and formatBytes', () => {
  it('formats a full date', () => {
    expect(formatFullDate(NOW, 'UTC')).toMatch(/Dec 11, 2026/)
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

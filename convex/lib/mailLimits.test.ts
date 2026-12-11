import { describe, expect, it } from 'vitest'
import { clampPage, MAIL_LIMITS, utf8Bytes, within } from './mailLimits'

describe('mail limits', () => {
  it('counts bytes, not characters', () => {
    expect(utf8Bytes('abc')).toBe(3)
    expect(utf8Bytes('é')).toBe(2)
  })

  it('clamps a page size to the list limit', () => {
    expect(clampPage(1000)).toBe(MAIL_LIMITS.listPage)
    expect(clampPage(0)).toBe(1)
    expect(clampPage(10.9)).toBe(10)
    expect(clampPage(Number.NaN)).toBe(MAIL_LIMITS.listPage)
  })

  it('checks text length', () => {
    expect(within('abc', 3)).toBe(true)
    expect(within('abcd', 3)).toBe(false)
  })

  it('gives each limit a positive whole number', () => {
    for (const value of Object.values(MAIL_LIMITS)) {
      expect(Number.isInteger(value) && value > 0).toBe(true)
    }
  })
})

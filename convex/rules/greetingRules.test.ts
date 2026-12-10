import { describe, expect, it } from 'vitest'
import { FALLBACK_GREETING, pickGreeting } from './greetingRules'

describe('pickGreeting', () => {
  it('uses the stored message', () => {
    expect(pickGreeting({ stored: ' Hi ', readFromDb: true })).toBe('Hi')
  })

  it('falls back when nothing is stored', () => {
    expect(pickGreeting({ stored: undefined, readFromDb: true })).toBe(FALLBACK_GREETING)
    expect(pickGreeting({ stored: '  ', readFromDb: true })).toBe(FALLBACK_GREETING)
  })

  it('falls back when the flag is off', () => {
    expect(pickGreeting({ stored: 'Hi', readFromDb: false })).toBe(FALLBACK_GREETING)
  })
})

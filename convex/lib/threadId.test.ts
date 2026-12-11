import { describe, expect, it } from 'vitest'
import { threadIdOf } from './threadId'

describe('threadIdOf', () => {
  it('trims and removes angle brackets', () => {
    expect(threadIdOf('  <t1@example.test>  ')).toBe('t1@example.test')
  })

  it('refuses a value that is not a string', () => {
    expect(threadIdOf(5)).toBeNull()
    expect(threadIdOf(null)).toBeNull()
  })

  it('refuses an empty id, an id with a space and an id that is too long', () => {
    expect(threadIdOf('  ')).toBeNull()
    expect(threadIdOf('a b')).toBeNull()
    expect(threadIdOf('a'.repeat(999))).toBeNull()
    expect(threadIdOf('a'.repeat(998))).toBe('a'.repeat(998))
  })
})

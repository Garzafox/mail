import { describe, expect, it } from 'vitest'
import { emailOf, sessionTokenOf, userSubjectOf, vEmail } from './brand'

describe('brand constructors', () => {
  it('trims and lowercases a valid email', () => {
    expect(emailOf('  Ana@Example.COM ')).toBe('ana@example.com')
  })

  it('rejects an invalid email and a non-string', () => {
    expect(emailOf('not-an-email')).toBeNull()
    expect(emailOf(42)).toBeNull()
  })

  it('accepts a non-empty user subject only', () => {
    expect(userSubjectOf('user|123')).toBe('user|123')
    expect(userSubjectOf('')).toBeNull()
    expect(userSubjectOf(undefined)).toBeNull()
  })

  it('accepts a non-empty session token only', () => {
    expect(sessionTokenOf('abc')).toBe('abc')
    expect(sessionTokenOf('')).toBeNull()
  })

  it('exposes a Convex string validator', () => {
    expect(vEmail.kind).toBe('string')
  })
})

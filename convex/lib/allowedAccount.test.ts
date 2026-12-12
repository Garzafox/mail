import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAllowedAccount, isAllowedIdentity, requireAllowedAccount } from './allowedAccount'
import { emailOf } from './brand'

const allowed = emailOf('owner@example.test') ?? undefined

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('isAllowedAccount', () => {
  it('accepts the same address after normalization', () => {
    expect(isAllowedAccount(' Owner@Example.TEST ', allowed)).toBe(true)
  })

  it('refuses another address, a non-string and a missing session email', () => {
    expect(isAllowedAccount('other@example.test', allowed)).toBe(false)
    expect(isAllowedAccount(42, allowed)).toBe(false)
    expect(isAllowedAccount(undefined, allowed)).toBe(false)
  })

  it('refuses everyone when no account is configured', () => {
    expect(isAllowedAccount('owner@example.test', undefined)).toBe(false)
  })

  it('refuses a domain match and a suffix match', () => {
    expect(isAllowedAccount('x@example.test', allowed)).toBe(false)
    expect(isAllowedAccount('notowner@example.test', allowed)).toBe(false)
  })
})

describe('requireAllowedAccount', () => {
  it('reads ALLOWED_EMAIL from the environment', () => {
    vi.stubEnv('ALLOWED_EMAIL', 'owner@example.test')
    expect(() => {
      requireAllowedAccount({ email: 'owner@example.test', emailVerified: true })
    }).not.toThrow()
    expect(() => {
      requireAllowedAccount({ email: 'other@example.test', emailVerified: true })
    }).toThrow('FORBIDDEN')
  })
})

describe('isAllowedIdentity', () => {
  it('accepts the verified allowed address', () => {
    expect(isAllowedIdentity({ email: 'OWNER@example.test', emailVerified: true }, allowed)).toBe(
      true,
    )
  })

  it('accepts the email_verified claim that the Better Auth JWT carries', () => {
    expect(isAllowedIdentity({ email: 'owner@example.test', email_verified: true }, allowed)).toBe(
      true,
    )
  })

  it.each([
    ['an unverified address', { email: 'owner@example.test', emailVerified: false }],
    ['an unverified JWT claim', { email: 'owner@example.test', email_verified: false }],
    ['a JWT claim that is not true', { email: 'owner@example.test', email_verified: 'true' }],
    ['no verified claim', { email: 'owner@example.test' }],
    ['a verified claim that is not true', { email: 'owner@example.test', emailVerified: 'true' }],
    ['another address', { email: 'other@example.test', emailVerified: true }],
  ])('refuses %s', (_name, identity) => {
    expect(isAllowedIdentity(identity, allowed)).toBe(false)
  })
})

describe('requireAllowedAccount and email_verified', () => {
  it('refuses an unverified address', () => {
    vi.stubEnv('ALLOWED_EMAIL', 'owner@example.test')
    expect(() => {
      requireAllowedAccount({ email: 'owner@example.test' })
    }).toThrow('FORBIDDEN')
  })
})

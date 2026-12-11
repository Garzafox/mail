import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAllowedAccount, requireAllowedAccount } from './allowedAccount'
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
      requireAllowedAccount({ email: 'owner@example.test' })
    }).not.toThrow()
    expect(() => {
      requireAllowedAccount({ email: 'other@example.test' })
    }).toThrow('FORBIDDEN')
  })
})

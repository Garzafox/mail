import { describe, expect, it } from 'vitest'
import { type Email, emailOf } from '../lib/brand'
import { decideSignIn, type SignInInput } from './signIn'

function allowed(value: string): Email {
  const email = emailOf(value)
  if (email === null) throw new Error('bad fixture')
  return email
}

const OWNER = allowed('owner@example.test')
const SUB = '1000000000000000000001'

const profile = (overrides: Record<string, unknown> = {}) => ({
  sub: SUB,
  email: 'owner@example.test',
  email_verified: true,
  ...overrides,
})

const input = (overrides: Partial<SignInInput> = {}): SignInInput => ({
  action: 'sign-in',
  providerId: 'google',
  profile: profile(),
  allowedEmail: OWNER,
  pinnedSubs: [SUB],
  ...overrides,
})

describe('decideSignIn', () => {
  it('accepts the allowed account with the pinned sub', () => {
    expect(decideSignIn(input())).toEqual({ ok: true, sub: SUB })
  })

  it('accepts the first sign-in and returns the sub to pin', () => {
    expect(decideSignIn(input({ action: 'create-user', pinnedSubs: [] }))).toEqual({
      ok: true,
      sub: SUB,
    })
  })

  it('compares the full normalized address', () => {
    const upper = input({ profile: profile({ email: '  OWNER@Example.TEST ' }) })
    expect(decideSignIn(upper)).toEqual({ ok: true, sub: SUB })
  })

  it.each([
    ['another address', 'other@example.test'],
    ['a longer address with the same suffix', 'xowner@example.test'],
    ['the same local part on a subdomain', 'owner@mail.example.test'],
    ['the same local part on another domain', 'owner@example.test.invalid'],
  ])('refuses %s', (_name, email) => {
    expect(decideSignIn(input({ profile: profile({ email }) }))).toEqual({
      ok: false,
      reason: 'email_not_allowed',
    })
  })

  it.each([false, 'false', undefined, 1])('refuses an unverified address (%s)', (verified) => {
    expect(decideSignIn(input({ profile: profile({ email_verified: verified }) }))).toEqual({
      ok: false,
      reason: 'email_unverified',
    })
  })

  it('accepts the string form of a verified address', () => {
    expect(decideSignIn(input({ profile: profile({ email_verified: 'true' }) })).ok).toBe(true)
  })

  it('refuses a sub that is not the pinned sub', () => {
    expect(decideSignIn(input({ profile: profile({ sub: '2000000000000000000002' }) }))).toEqual({
      ok: false,
      reason: 'sub_mismatch',
    })
  })

  it('refuses a second identity after the pin', () => {
    expect(decideSignIn(input({ action: 'create-user' }))).toEqual({
      ok: false,
      reason: 'sub_mismatch',
    })
    expect(decideSignIn(input({ action: 'link-account' }))).toEqual({
      ok: false,
      reason: 'sub_mismatch',
    })
  })

  it('refuses a sign-in or a link before the first pin', () => {
    expect(decideSignIn(input({ pinnedSubs: [] })).ok).toBe(false)
    expect(decideSignIn(input({ action: 'link-account', pinnedSubs: [] })).ok).toBe(false)
  })

  it('refuses when more than one sub is stored', () => {
    expect(decideSignIn(input({ pinnedSubs: [SUB, SUB] }))).toEqual({
      ok: false,
      reason: 'sub_mismatch',
    })
  })

  it('refuses when no allowed address is set', () => {
    expect(decideSignIn(input({ allowedEmail: undefined }))).toEqual({
      ok: false,
      reason: 'not_configured',
    })
  })

  it('refuses another provider', () => {
    expect(decideSignIn(input({ providerId: 'github' }))).toEqual({
      ok: false,
      reason: 'wrong_provider',
    })
  })

  it.each([
    ['no profile', undefined],
    ['no sub', { email: 'owner@example.test', email_verified: true }],
    ['an empty sub', profile({ sub: '' })],
    ['a sub that is not a string', profile({ sub: 1 })],
    ['no address', { sub: SUB, email_verified: true }],
    ['an address that is not valid', profile({ email: 'owner' })],
  ])('refuses a profile with %s', (_name, value) => {
    expect(decideSignIn(input({ profile: value }))).toEqual({ ok: false, reason: 'bad_profile' })
  })
})

import { describe, expect, it } from 'vitest'
import {
  emailOf,
  messageIdOf,
  resendEmailIdOf,
  sessionTokenOf,
  svixIdOf,
  threadIdOf,
  userSubjectOf,
  vEmail,
  vMessageId,
  vThreadId,
} from './brand'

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

describe('mail brand constructors', () => {
  it('strips angle brackets from a message id', () => {
    expect(messageIdOf(' <abc@example.test> ')).toBe('abc@example.test')
  })

  it('rejects an empty id, an id with space and a non-string', () => {
    expect(messageIdOf('<>')).toBeNull()
    expect(messageIdOf('a b')).toBeNull()
    expect(messageIdOf(7)).toBeNull()
    expect(messageIdOf('x'.repeat(999))).toBeNull()
  })

  it('builds a thread id the same way as a message id', () => {
    expect(threadIdOf('<root@example.test>')).toBe('root@example.test')
    expect(threadIdOf('')).toBeNull()
  })

  it('accepts opaque svix and resend ids and refuses space', () => {
    expect(svixIdOf('msg_2abc')).toBe('msg_2abc')
    expect(svixIdOf('msg 1')).toBeNull()
    expect(svixIdOf('')).toBeNull()
    expect(resendEmailIdOf('4ef9a417')).toBe('4ef9a417')
    expect(resendEmailIdOf(undefined)).toBeNull()
  })

  it('exposes Convex string validators', () => {
    expect(vMessageId.kind).toBe('string')
    expect(vThreadId.kind).toBe('string')
  })
})

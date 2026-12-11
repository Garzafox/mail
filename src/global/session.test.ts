import { describe, expect, it } from 'vitest'
import { requireToken, UnauthenticatedError } from './session.ts'

describe('requireToken', () => {
  it('returns the token of a signed-in caller', async () => {
    expect(await requireToken(() => Promise.resolve('jwt'))).toBe('jwt')
  })

  it('refuses a caller without a session', async () => {
    await expect(requireToken(() => Promise.resolve(null))).rejects.toThrow(UnauthenticatedError)
  })
})

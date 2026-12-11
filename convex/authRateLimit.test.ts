import { convexTest } from 'convex-test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { internal } from './_generated/api'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const RULE = { window: 60, max: 5 }

afterEach(() => {
  vi.useRealTimers()
})

describe('authRateLimit:consume', () => {
  it('allows 5 attempts in one minute for one bucket and refuses the 6th', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(1_000_000)
    const t = convexTest(schema, modules)
    const results = []
    for (let attempt = 0; attempt < 6; attempt += 1) {
      results.push(
        await t.mutation(internal.authRateLimit.consume, { bucket: '/sign-in/social', ...RULE }),
      )
    }
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, true, true, false])
    expect(results[5]?.retryAfter).toBe(60)
    expect(
      (await t.mutation(internal.authRateLimit.consume, { bucket: '/get-session', ...RULE }))
        .allowed,
    ).toBe(true)
    vi.setSystemTime(1_060_000)
    expect(
      (await t.mutation(internal.authRateLimit.consume, { bucket: '/sign-in/social', ...RULE }))
        .allowed,
    ).toBe(true)
  })
})

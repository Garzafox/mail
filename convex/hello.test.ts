import { convexTest } from 'convex-test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('hello:greeting', () => {
  it('returns the fallback when the table is empty', async () => {
    const t = convexTest(schema, modules)
    expect(await t.query(api.hello.greeting, {})).toBe('Hello from Convex')
  })

  it('returns the stored message', async () => {
    const t = convexTest(schema, modules)
    await t.run((ctx) => ctx.db.insert('greetings', { message: 'Hola' }))
    expect(await t.query(api.hello.greeting, {})).toBe('Hola')
  })

  it('returns the fallback when the kill switch is on', async () => {
    vi.stubEnv('FLAG_KILL_HELLO_READ_FROM_DB', '1')
    const t = convexTest(schema, modules)
    await t.run((ctx) => ctx.db.insert('greetings', { message: 'Hola' }))
    expect(await t.query(api.hello.greeting, {})).toBe('Hello from Convex')
  })
})

describe('guarded functions', () => {
  it('refuse a caller without identity', async () => {
    const t = convexTest(schema, modules)
    await expect(t.query(api.hello.whoami, {})).rejects.toThrow('UNAUTHENTICATED')
    await expect(t.mutation(api.hello.setGreeting, { message: 'x' })).rejects.toThrow(
      'UNAUTHENTICATED',
    )
  })

  const owner = { subject: 'user-1', email: 'Owner@Example.test', emailVerified: true }

  it('refuse a signed-in caller that is not the allowed account', async () => {
    vi.stubEnv('ALLOWED_EMAIL', 'owner@example.test')
    const base = convexTest(schema, modules)
    const callers = [
      { ...owner, email: 'other@example.test' },
      { ...owner, emailVerified: false },
      { subject: 'user-1' },
    ]
    for (const identity of callers) {
      await expect(base.withIdentity(identity).query(api.hello.whoami, {})).rejects.toThrow(
        'FORBIDDEN',
      )
      await expect(
        base.withIdentity(identity).mutation(api.hello.setGreeting, { message: 'x' }),
      ).rejects.toThrow('FORBIDDEN')
    }
  })

  it('refuse every caller when no allowed address is set', async () => {
    const t = convexTest(schema, modules).withIdentity(owner)
    await expect(t.query(api.hello.whoami, {})).rejects.toThrow('FORBIDDEN')
  })

  it('serve the allowed account', async () => {
    vi.stubEnv('ALLOWED_EMAIL', 'owner@example.test')
    const t = convexTest(schema, modules).withIdentity(owner)
    expect(await t.query(api.hello.whoami, {})).toBe('user-1')
    await t.mutation(api.hello.setGreeting, { message: 'First' })
    await t.mutation(api.hello.setGreeting, { message: 'Second' })
    expect(await t.query(api.hello.greeting, {})).toBe('Second')
  })
})

import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { SEED_SUBJECT } from './e2eSeed'
import { OWNER } from './mailFixtures'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const OPTS = { numItems: 10, cursor: null }

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', OWNER)
  vi.stubEnv('APP_ENV', 'ci')
  vi.stubEnv('SITE_URL', 'http://localhost:4174')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

async function inboxSubjects(t: ReturnType<typeof convexTest>) {
  const me = t.withIdentity({ subject: 's1', email: OWNER, emailVerified: true })
  const page = await me.query(api.mail.listFolder, { folder: 'inbox', paginationOpts: OPTS })
  return page.page.map((row) => row.subject)
}

describe('the local seed', () => {
  it('stores one thread once when the fake login is on', async () => {
    vi.stubEnv('E2E_FAKE_LOGIN', '1')
    const t = convexTest(schema, modules)
    expect(await t.action(internal.e2eSeed.seed, {})).toBe(true)
    expect(await t.action(internal.e2eSeed.seed, {})).toBe(true)
    expect(await inboxSubjects(t)).toEqual([SEED_SUBJECT])
  })

  it('writes nothing when the fake login is off', async () => {
    const t = convexTest(schema, modules)
    expect(await t.action(internal.e2eSeed.seed, {})).toBe(false)
    expect(await inboxSubjects(t)).toEqual([])
  })

  it('refuses to run on production', async () => {
    vi.stubEnv('E2E_FAKE_LOGIN', '1')
    vi.stubEnv('APP_ENV', 'production')
    const t = convexTest(schema, modules)
    await expect(t.action(internal.e2eSeed.seed, {})).rejects.toThrow()
    vi.stubEnv('APP_ENV', 'ci')
    expect(await inboxSubjects(t)).toEqual([])
  })
})

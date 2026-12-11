import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { internal } from './_generated/api'
import { inbound, OWNER } from './mailFixtures'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')
const ORIGIN = 'https://mail.example.test'

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', OWNER)
  vi.stubEnv('SITE_URL', ORIGIN)
  vi.stubEnv('BETTER_AUTH_SECRET', crypto.randomUUID() + crypto.randomUUID())
})

afterEach(() => {
  vi.unstubAllEnvs()
})

async function seed() {
  const t = convexTest(schema, modules)
  const stored = await t.mutation(
    internal.ingest.storeMessage,
    inbound('a', {
      attachments: [{ fileName: 'evil".html', contentType: 'text/html', size: 5 }],
    }),
  )
  const storageId = await t.run((ctx) =>
    ctx.storage.store(new Blob(['<script>x</script>'], { type: 'text/html' })),
  )
  const id = stored.attachmentIds[0]
  if (id === undefined) throw new Error('no attachment')
  return { t, id, storageId }
}

describe('GET /attachment', () => {
  it('refuses a caller without a session', async () => {
    const { t, id } = await seed()
    const response = await t.fetch(`/attachment?id=${id}`)
    expect(response.status).toBe(401)
  })

  it('refuses a session of another account', async () => {
    const { t, id } = await seed()
    const other = t.withIdentity({
      subject: 's2',
      email: 'other@example.test',
      emailVerified: true,
    })
    expect((await other.fetch(`/attachment?id=${id}`)).status).toBe(403)
  })

  it('returns 404 for a pending attachment and for a bad id', async () => {
    const { t, id } = await seed()
    const me = t.withIdentity({ subject: 's1', email: OWNER, emailVerified: true })
    expect((await me.fetch(`/attachment?id=${id}`)).status).toBe(404)
    expect((await me.fetch('/attachment?id=nope')).status).toBe(404)
    expect((await me.fetch('/attachment')).status).toBe(404)
  })

  it('sends the file as a download that no browser can render', async () => {
    const { t, id, storageId } = await seed()
    await t.mutation(internal.ingest.setAttachmentStored, { id, storageId })
    const me = t.withIdentity({ subject: 's1', email: OWNER, emailVerified: true })
    const response = await me.fetch(`/attachment?id=${id}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/octet-stream')
    expect(response.headers.get('content-disposition')).toMatch(
      /^attachment; filename="evil_\.html"/,
    )
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('content-security-policy')).toContain('sandbox')
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(await response.text()).toBe('<script>x</script>')
  })
})

describe('OPTIONS /attachment', () => {
  it('answers the app origin and refuses any other origin', async () => {
    const t = convexTest(schema, modules)
    const ok = await t.fetch('/attachment', { method: 'OPTIONS', headers: { origin: ORIGIN } })
    expect(ok.status).toBe(204)
    expect(ok.headers.get('access-control-allow-headers')).toBe('authorization')
    const bad = await t.fetch('/attachment', {
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example.test' },
    })
    expect(bad.status).toBe(403)
  })
})

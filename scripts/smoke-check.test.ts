import { describe, expect, it } from 'vitest'
import {
  formatSmoke,
  parseTarget,
  runSmoke,
  type Fetcher,
  type SmokeTarget,
} from './smoke-check.ts'

const SHA = 'a'.repeat(40)
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'"

const TARGET: SmokeTarget = {
  environment: 'staging',
  webUrl: 'https://web.example.test',
  siteUrl: 'https://site.example.test',
  expectIngest: true,
}

type Overrides = Partial<Record<string, () => Response | Promise<Response>>>

function fetcherOf(overrides: Overrides = {}): Fetcher {
  const table: Record<string, () => Response | Promise<Response>> = {
    'GET https://web.example.test/healthz': () =>
      Response.json({ status: 'ok', env: 'staging', sha: SHA }),
    'GET https://web.example.test/sign-in': () =>
      new Response('<html></html>', { headers: { 'content-security-policy': CSP } }),
    'POST https://site.example.test/resend/webhook': () => new Response('x', { status: 401 }),
    'GET https://site.example.test/attachment?id=smoke': () => new Response(null, { status: 401 }),
    ...overrides,
  }
  return (url, init) => {
    const key = `${init?.method ?? 'GET'} ${url}`
    const handler = table[key]
    if (handler === undefined) return Promise.reject(new Error('no route'))
    return Promise.resolve(handler())
  }
}

async function runWith(overrides: Overrides, target: SmokeTarget = TARGET) {
  return runSmoke(target, fetcherOf(overrides))
}

function failed(checks: readonly { id: string; ok: boolean }[]): string[] {
  return checks.filter((check) => !check.ok).map((check) => check.id)
}

describe('parseTarget', () => {
  it('trims trailing slashes and accepts staging and production', () => {
    const target = parseTarget({
      environment: 'production',
      webUrl: 'https://web.example.test/',
      siteUrl: 'https://site.example.test',
      expectIngest: true,
    })
    expect(target.webUrl).toBe('https://web.example.test')
    expect(target.environment).toBe('production')
  })

  it.each([
    ['an unknown environment', { environment: 'dev' }],
    ['an http url', { webUrl: 'http://web.example.test' }],
    ['a url with a path', { siteUrl: 'https://site.example.test/api' }],
    ['an empty url', { webUrl: '' }],
  ])('refuses %s', (_name, change) => {
    expect(() =>
      parseTarget({
        environment: 'staging',
        webUrl: 'https://web.example.test',
        siteUrl: 'https://site.example.test',
        expectIngest: true,
        ...change,
      }),
    ).toThrow()
  })
})

describe('runSmoke', () => {
  it('passes when every answer is as expected', async () => {
    const checks = await runWith({})
    expect(failed(checks)).toEqual([])
    expect(checks).toHaveLength(4)
  })

  it('fails the health check on a wrong status, shape or environment', async () => {
    const status = await runWith({
      'GET https://web.example.test/healthz': () => new Response(null, { status: 502 }),
    })
    const shape = await runWith({
      'GET https://web.example.test/healthz': () => Response.json({ status: 'bad' }),
    })
    const env = await runWith({
      'GET https://web.example.test/healthz': () =>
        Response.json({ status: 'ok', env: 'production', sha: SHA }),
    })
    expect(failed(status)).toEqual(['HEALTH'])
    expect(failed(shape)).toEqual(['HEALTH'])
    expect(failed(env)).toEqual(['HEALTH'])
  })

  it('fails the sign-in check without a policy or with an unsafe one', async () => {
    const missing = await runWith({
      'GET https://web.example.test/sign-in': () => new Response('x'),
    })
    const unsafe = await runWith({
      'GET https://web.example.test/sign-in': () =>
        new Response('x', { headers: { 'content-security-policy': "script-src 'unsafe-inline'" } }),
    })
    const down = await runWith({
      'GET https://web.example.test/sign-in': () => new Response('x', { status: 500 }),
    })
    expect(failed(missing)).toEqual(['SIGN_IN'])
    expect(failed(unsafe)).toEqual(['SIGN_IN'])
    expect(failed(down)).toEqual(['SIGN_IN'])
  })

  it('reads the webhook status when ingest must be on', async () => {
    const off = await runWith({
      'POST https://site.example.test/resend/webhook': () => new Response(null, { status: 503 }),
    })
    const config = await runWith({
      'POST https://site.example.test/resend/webhook': () => new Response(null, { status: 500 }),
    })
    const open = await runWith({
      'POST https://site.example.test/resend/webhook': () => new Response(null, { status: 200 }),
    })
    expect(failed(off)).toEqual(['WEBHOOK'])
    expect(failed(config)).toEqual(['WEBHOOK'])
    expect(failed(open)).toEqual(['WEBHOOK'])
  })

  it('reads the webhook status when ingest must be off', async () => {
    const target = { ...TARGET, expectIngest: false }
    const off = await runWith(
      {
        'POST https://site.example.test/resend/webhook': () => new Response(null, { status: 503 }),
      },
      target,
    )
    const on = await runWith({}, target)
    expect(failed(off)).toEqual([])
    expect(failed(on)).toEqual(['WEBHOOK'])
  })

  it('fails the attachment check when the download does not need a session', async () => {
    const checks = await runWith({
      'GET https://site.example.test/attachment?id=smoke': () =>
        new Response(null, { status: 404 }),
    })
    expect(failed(checks)).toEqual(['ATTACHMENT'])
  })

  it('reports a network error as a failed check without a body', async () => {
    const checks = await runSmoke(TARGET, () => Promise.reject(new TypeError('secret detail')))
    expect(failed(checks)).toEqual(['HEALTH', 'SIGN_IN', 'WEBHOOK', 'ATTACHMENT'])
    expect(JSON.stringify(checks)).not.toContain('secret detail')
  })
})

describe('formatSmoke', () => {
  it('prints one line per check and sets ok', () => {
    const report = formatSmoke([
      { id: 'HEALTH', ok: true, detail: 'fine' },
      { id: 'WEBHOOK', ok: false, detail: 'bad' },
    ])
    expect(report.lines).toEqual(['pass HEALTH: fine', 'fail WEBHOOK: bad'])
    expect(report.ok).toBe(false)
  })
})

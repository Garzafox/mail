import { DAY_MS as DAY } from '../convex/lib/time.ts'
import { Temporal } from 'temporal-polyfill'
import { describe, expect, it } from 'vitest'
import {
  formatSmoke,
  parseTarget,
  runSmoke,
  type Fetcher,
  type SmokeTarget,
  type TlsConnector,
  type TlsOutcome,
  type TlsProbe,
  TlsRefusedError,
} from './smoke-check.ts'

const SHA = 'a'.repeat(40)
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'"

const TARGET: SmokeTarget = {
  environment: 'staging',
  webUrl: 'https://web.example.test',
  siteUrl: 'https://site.example.test',
  expectIngest: true,
  minCertDays: 14,
}

const NOW = Temporal.Instant.from('2026-12-12T00:00:00Z').epochMilliseconds
const GOOD_CERT: TlsOutcome = {
  protocol: 'TLSv1.3',
  authorized: true,
  validToMs: NOW + 60 * DAY,
}

function connectorOf(
  accept: (probe: TlsProbe) => TlsOutcome | null = (probe) =>
    probe.minVersion === 'TLSv1' ? null : { ...GOOD_CERT, protocol: probe.maxVersion },
): TlsConnector {
  return (probe) => {
    const outcome = accept(probe)
    return outcome === null ? Promise.reject(new TlsRefusedError()) : Promise.resolve(outcome)
  }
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

async function runWith(
  overrides: Overrides,
  target: SmokeTarget = TARGET,
  connector: TlsConnector = connectorOf(),
) {
  return runSmoke(target, fetcherOf(overrides), connector, NOW)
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
      minCertDays: 14,
    })
    expect(target.webUrl).toBe('https://web.example.test')
    expect(target.environment).toBe('production')
  })

  it.each([
    ['an unknown environment', { environment: 'dev' }],
    ['an http url', { webUrl: 'http://web.example.test' }],
    ['a url with a path', { siteUrl: 'https://site.example.test/api' }],
    ['an empty url', { webUrl: '' }],
    ['zero days', { minCertDays: 0 }],
    ['a fraction of a day', { minCertDays: 1.5 }],
    ['not a number', { minCertDays: Number.NaN }],
  ])('refuses %s', (_name, change) => {
    expect(() =>
      parseTarget({
        environment: 'staging',
        webUrl: 'https://web.example.test',
        siteUrl: 'https://site.example.test',
        expectIngest: true,
        minCertDays: 14,
        ...change,
      }),
    ).toThrow()
  })
})

describe('runSmoke', () => {
  it('passes when every answer is as expected', async () => {
    const checks = await runWith({})
    expect(failed(checks)).toEqual([])
    expect(checks).toHaveLength(5)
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
    const checks = await runSmoke(
      TARGET,
      () => Promise.reject(new TypeError('secret detail')),
      connectorOf(),
      NOW,
    )
    expect(failed(checks)).toEqual(['HEALTH', 'SIGN_IN', 'WEBHOOK', 'ATTACHMENT'])
    expect(JSON.stringify(checks)).not.toContain('secret detail')
  })
})

describe('the TLS check', () => {
  const tlsOf = (checks: readonly { id: string; ok: boolean; detail: string }[]) =>
    checks.find((check) => check.id === 'TLS')

  it('passes for TLS 1.3 with a certificate valid for enough days', async () => {
    const check = tlsOf(await runWith({}))
    expect(check?.ok).toBe(true)
    expect(check?.detail).toContain('60 days')
  })

  it('probes the host of the web url on port 443 with the three version ranges', async () => {
    const probes: TlsProbe[] = []
    await runWith(
      {},
      TARGET,
      connectorOf((probe) => {
        probes.push(probe)
        return probe.minVersion === 'TLSv1' ? null : GOOD_CERT
      }),
    )
    expect(probes).toEqual([
      { host: 'web.example.test', port: 443, minVersion: 'TLSv1', maxVersion: 'TLSv1.1' },
      { host: 'web.example.test', port: 443, minVersion: 'TLSv1.2', maxVersion: 'TLSv1.3' },
      { host: 'web.example.test', port: 443, minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' },
    ])
  })

  it('uses the port of the web url', async () => {
    const hosts: number[] = []
    await runWith(
      {},
      { ...TARGET, webUrl: 'https://web.example.test:8443' },
      connectorOf((probe) => {
        hosts.push(probe.port)
        return probe.minVersion === 'TLSv1' ? null : GOOD_CERT
      }),
    )
    expect(new Set(hosts)).toEqual(new Set([8443]))
  })

  it('fails when TLS 1.0 or 1.1 connects', async () => {
    const check = tlsOf(
      await runWith(
        {},
        TARGET,
        connectorOf(() => GOOD_CERT),
      ),
    )
    expect(check).toMatchObject({ ok: false, detail: 'the server accepts TLS 1.0 or 1.1' })
  })

  it('fails when TLS 1.2 does not connect', async () => {
    const connector = connectorOf((probe) =>
      probe.minVersion === 'TLSv1' || probe.maxVersion === 'TLSv1.2' ? null : GOOD_CERT,
    )
    const check = tlsOf(await runWith({}, TARGET, connector))
    expect(check).toMatchObject({ ok: false, detail: 'the server refuses TLS 1.2' })
  })

  it.each(['timeout', 'ECONNRESET', 'ENOTFOUND'])(
    'fails and does not call a %s a refusal',
    async (code) => {
      const connector: TlsConnector = () => Promise.reject(new Error(code))
      const check = tlsOf(await runWith({}, TARGET, connector))
      expect(check?.ok).toBe(false)
      expect(check?.detail).not.toContain('refuses')
    },
  )

  it('fails when only the legacy probe has a network error', async () => {
    const connector: TlsConnector = (probe) =>
      probe.minVersion === 'TLSv1'
        ? Promise.reject(new Error('timeout'))
        : Promise.resolve(GOOD_CERT)
    const check = tlsOf(await runWith({}, TARGET, connector))
    expect(check?.ok).toBe(false)
    expect(check?.detail).toBe('the request failed or timed out')
  })

  it('fails when no TLS 1.2 or 1.3 connection works', async () => {
    const check = tlsOf(
      await runWith(
        {},
        TARGET,
        connectorOf(() => null),
      ),
    )
    expect(check?.ok).toBe(false)
  })

  it('fails when the negotiated protocol is not 1.2 or 1.3', async () => {
    const connector = connectorOf((probe) =>
      probe.minVersion === 'TLSv1' ? null : { ...GOOD_CERT, protocol: 'TLSv1.1' },
    )
    const check = tlsOf(await runWith({}, TARGET, connector))
    expect(check?.ok).toBe(false)
  })

  it('fails when the Node CA store does not trust the certificate', async () => {
    const connector = connectorOf((probe) =>
      probe.minVersion === 'TLSv1' ? null : { ...GOOD_CERT, authorized: false },
    )
    const check = tlsOf(await runWith({}, TARGET, connector))
    expect(check).toMatchObject({ ok: false })
    expect(check?.detail).toContain('not trusted')
  })

  it.each([
    ['expires in 13 days', 13 * DAY, false],
    ['expires in 14 days', 14 * DAY, true],
    ['is already expired', -DAY, false],
    ['has no readable end date', Number.NaN, false],
  ])('the certificate that %s gives ok=%s', async (_name, offset, ok) => {
    const connector = connectorOf((probe) =>
      probe.minVersion === 'TLSv1' ? null : { ...GOOD_CERT, validToMs: NOW + offset },
    )
    expect(tlsOf(await runWith({}, TARGET, connector))?.ok).toBe(ok)
  })

  it('uses the number of days of the target', async () => {
    const connector = connectorOf((probe) =>
      probe.minVersion === 'TLSv1' ? null : { ...GOOD_CERT, validToMs: NOW + 20 * DAY },
    )
    const strict = await runWith({}, { ...TARGET, minCertDays: 30 }, connector)
    expect(tlsOf(strict)?.ok).toBe(false)
    expect(tlsOf(strict)?.detail).toContain('30')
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

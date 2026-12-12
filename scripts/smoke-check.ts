import { connect, type TLSSocket } from 'node:tls'
import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'
import { DAY_MS, nowMs } from '../convex/lib/time.ts'

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>
export type SmokeId = 'HEALTH' | 'SIGN_IN' | 'WEBHOOK' | 'ATTACHMENT' | 'TLS'
export type SmokeCheck = { id: SmokeId; ok: boolean; detail: string }
export type SmokeTarget = {
  environment: 'staging' | 'production'
  webUrl: string
  siteUrl: string
  expectIngest: boolean
  minCertDays: number
}

export type TlsVersion = 'TLSv1' | 'TLSv1.1' | 'TLSv1.2' | 'TLSv1.3'
export type TlsProbe = Readonly<{
  host: string
  port: number
  minVersion: TlsVersion
  maxVersion: TlsVersion
}>
export type TlsOutcome = Readonly<{
  protocol: string | null
  authorized: boolean
  validToMs: number
}>
export type TlsConnector = (probe: TlsProbe) => Promise<TlsOutcome>

const WEBHOOK_PATH = '/resend/webhook'
const TIMEOUT_MS = 15_000
const TLS_PORT = 443
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PROTOCOL_REFUSALS = new Set([
  'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
  'ERR_SSL_UNSUPPORTED_PROTOCOL',
  'ERR_SSL_WRONG_VERSION_NUMBER',
  'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR',
])
const TRUST_ERROR = /^(CERT_|UNABLE_TO_|DEPTH_ZERO_|SELF_SIGNED_|ERR_TLS_CERT_)/
const CERT_DATE = /^([A-Z][a-z]{2}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4}) GMT$/
const HTTP_OK = 200
const HTTP_UNAUTHORIZED = 401
const HTTP_SERVER_ERROR = 500
const HTTP_UNAVAILABLE = 503

const healthSchema = z.object({
  status: z.literal('ok'),
  env: z.string(),
  sha: z.string(),
})

const urlSchema = z
  .url({ protocol: /^https$/ })
  .transform((value) => value.replace(/\/+$/, ''))
  .refine((value) => new URL(value).pathname === '/')

export function parseTarget(input: {
  environment: string
  webUrl: string
  siteUrl: string
  expectIngest: boolean
  minCertDays: number
}): SmokeTarget {
  return {
    environment: z.enum(['staging', 'production']).parse(input.environment),
    webUrl: urlSchema.parse(input.webUrl),
    siteUrl: urlSchema.parse(input.siteUrl),
    expectIngest: input.expectIngest,
    minCertDays: z.number().int().min(1).max(365).parse(input.minCertDays),
  }
}

async function attempt(
  id: SmokeId,
  work: () => Promise<{ ok: boolean; detail: string }>,
): Promise<SmokeCheck> {
  try {
    return { id, ...(await work()) }
  } catch {
    return { id, ok: false, detail: 'the request failed or timed out' }
  }
}

function withTimeout(init: RequestInit = {}): RequestInit {
  return { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), ...init }
}

async function checkHealth(target: SmokeTarget, fetcher: Fetcher): Promise<SmokeCheck> {
  return attempt('HEALTH', async () => {
    const response = await fetcher(`${target.webUrl}/healthz`, withTimeout())
    if (response.status !== HTTP_OK) {
      return { ok: false, detail: `/healthz answered ${String(response.status)}, expected 200` }
    }
    const parsed = healthSchema.safeParse(await response.json())
    if (!parsed.success) return { ok: false, detail: '/healthz body is not the health shape' }
    if (parsed.data.env !== target.environment) {
      return {
        ok: false,
        detail: `/healthz reports env ${parsed.data.env}, expected ${target.environment}`,
      }
    }
    return { ok: true, detail: `env ${parsed.data.env}, commit ${parsed.data.sha.slice(0, 7)}` }
  })
}

async function checkSignIn(target: SmokeTarget, fetcher: Fetcher): Promise<SmokeCheck> {
  return attempt('SIGN_IN', async () => {
    const response = await fetcher(`${target.webUrl}/sign-in`, withTimeout())
    if (response.status !== HTTP_OK) {
      return { ok: false, detail: `/sign-in answered ${String(response.status)}, expected 200` }
    }
    const csp = response.headers.get('content-security-policy') ?? ''
    if (csp === '') return { ok: false, detail: '/sign-in sends no Content-Security-Policy' }
    if (csp.includes('unsafe-inline') || csp.includes('unsafe-eval')) {
      return { ok: false, detail: 'the Content-Security-Policy allows unsafe script or style' }
    }
    return { ok: true, detail: 'page answers 200 with an enforced Content-Security-Policy' }
  })
}

function webhookVerdict(status: number, expectIngest: boolean): { ok: boolean; detail: string } {
  if (status === HTTP_UNAUTHORIZED) {
    return expectIngest
      ? { ok: true, detail: 'unsigned request refused with 401: secret set and ingest on' }
      : { ok: false, detail: 'ingest is on but the check expected it off' }
  }
  if (status === HTTP_UNAVAILABLE) {
    return expectIngest
      ? {
          ok: false,
          detail: 'ingest is off (503): set FLAG_SET_MAIL_INGEST or check the kill switch',
        }
      : { ok: true, detail: 'ingest is off (503), as expected' }
  }
  if (status === HTTP_SERVER_ERROR) {
    return {
      ok: false,
      detail: 'webhook answered 500: RESEND_WEBHOOK_SECRET or the env is missing',
    }
  }
  return { ok: false, detail: `webhook answered ${String(status)} for an unsigned request` }
}

async function checkWebhook(target: SmokeTarget, fetcher: Fetcher): Promise<SmokeCheck> {
  return attempt('WEBHOOK', async () => {
    const response = await fetcher(
      `${target.siteUrl}${WEBHOOK_PATH}`,
      withTimeout({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }),
    )
    return webhookVerdict(response.status, target.expectIngest)
  })
}

async function checkAttachment(target: SmokeTarget, fetcher: Fetcher): Promise<SmokeCheck> {
  return attempt('ATTACHMENT', async () => {
    const response = await fetcher(`${target.siteUrl}/attachment?id=smoke`, withTimeout())
    if (response.status === HTTP_UNAUTHORIZED) {
      return { ok: true, detail: 'download with no session refused with 401' }
    }
    return {
      ok: false,
      detail: `download with no session answered ${String(response.status)}, expected 401`,
    }
  })
}

export class TlsRefusedError extends Error {
  constructor() {
    super('TLS_VERSION_REFUSED')
    this.name = 'TlsRefusedError'
  }
}

export function parseCertEnd(text: string): number {
  const match = CERT_DATE.exec(text)
  const month = MONTHS.indexOf(match?.[1] ?? '') + 1
  if (match === null || month === 0) return Number.NaN
  try {
    return Temporal.ZonedDateTime.from(
      {
        timeZone: 'UTC',
        year: Number(match[6]),
        month,
        day: Number(match[2]),
        hour: Number(match[3]),
        minute: Number(match[4]),
        second: Number(match[5]),
      },
      { overflow: 'reject' },
    ).epochMilliseconds
  } catch {
    return Number.NaN
  }
}

export function nodeTlsConnector(probe: TlsProbe, timeoutMs = TIMEOUT_MS): Promise<TlsOutcome> {
  return new Promise((resolve, reject) => {
    const socket: TLSSocket = connect({
      host: probe.host,
      port: probe.port,
      servername: probe.host,
      minVersion: probe.minVersion,
      maxVersion: probe.maxVersion,
      ciphers: 'DEFAULT@SECLEVEL=0',
      timeout: timeoutMs,
    })
    socket.once('secureConnect', () => {
      const outcome = {
        protocol: socket.getProtocol(),
        authorized: socket.authorized,
        validToMs: parseCertEnd(socket.getPeerCertificate().valid_to),
      }
      socket.destroy()
      resolve(outcome)
    })
    socket.once('timeout', () => {
      socket.destroy()
      reject(new Error('timeout'))
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== undefined && TRUST_ERROR.test(error.code)) {
        resolve({ protocol: socket.getProtocol(), authorized: false, validToMs: Number.NaN })
        return
      }
      reject(
        error.code !== undefined && PROTOCOL_REFUSALS.has(error.code)
          ? new TlsRefusedError()
          : error,
      )
    })
  })
}

async function refused(connector: TlsConnector, probe: TlsProbe): Promise<boolean> {
  try {
    await connector(probe)
    return false
  } catch (error) {
    if (error instanceof TlsRefusedError) return true
    throw error
  }
}

function certVerdict(outcome: TlsOutcome, minDays: number, nowMs: number) {
  if (!outcome.authorized) {
    return { ok: false, detail: 'the certificate is not trusted by the Node CA store' }
  }
  const days = Math.floor((outcome.validToMs - nowMs) / DAY_MS)
  if (!Number.isFinite(days) || days < minDays) {
    return {
      ok: false,
      detail: `the certificate is valid for ${String(days)} days, expected ${String(minDays)} or more`,
    }
  }
  return {
    ok: true,
    detail: `certificate valid for ${String(days)} days, minimum ${String(minDays)}`,
  }
}

async function checkTls(
  target: SmokeTarget,
  connector: TlsConnector,
  nowMs: number,
): Promise<SmokeCheck> {
  return attempt('TLS', async () => {
    const url = new URL(target.webUrl)
    const base = { host: url.hostname, port: url.port === '' ? TLS_PORT : Number(url.port) }
    const legacy = { ...base, minVersion: 'TLSv1', maxVersion: 'TLSv1.1' } as const
    const modern = { ...base, minVersion: 'TLSv1.2', maxVersion: 'TLSv1.3' } as const
    const tls12 = { ...base, minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' } as const
    const [legacyRefused, accepted, only12] = await Promise.all([
      refused(connector, legacy),
      connector(modern),
      refused(connector, tls12).then((value) => !value),
    ])
    if (!legacyRefused) return { ok: false, detail: 'the server accepts TLS 1.0 or 1.1' }
    if (!only12) return { ok: false, detail: 'the server refuses TLS 1.2' }
    if (accepted.protocol !== 'TLSv1.2' && accepted.protocol !== 'TLSv1.3') {
      return { ok: false, detail: 'the server did not negotiate TLS 1.2 or 1.3' }
    }
    return certVerdict(accepted, target.minCertDays, nowMs)
  })
}

export async function runSmoke(
  target: SmokeTarget,
  fetcher: Fetcher,
  connector: TlsConnector,
  now: number = nowMs(),
): Promise<SmokeCheck[]> {
  return Promise.all([
    checkTls(target, connector, now),
    checkHealth(target, fetcher),
    checkSignIn(target, fetcher),
    checkWebhook(target, fetcher),
    checkAttachment(target, fetcher),
  ])
}

export function formatSmoke(checks: readonly SmokeCheck[]): { lines: string[]; ok: boolean } {
  const lines = checks.map((check) => `${check.ok ? 'pass' : 'fail'} ${check.id}: ${check.detail}`)
  return { lines, ok: checks.every((check) => check.ok) }
}

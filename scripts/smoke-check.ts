import { z } from 'zod'

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>
export type SmokeId = 'HEALTH' | 'SIGN_IN' | 'WEBHOOK' | 'ATTACHMENT'
export type SmokeCheck = { id: SmokeId; ok: boolean; detail: string }
export type SmokeTarget = {
  environment: 'staging' | 'production'
  webUrl: string
  siteUrl: string
  expectIngest: boolean
}

const WEBHOOK_PATH = '/resend/webhook'
const TIMEOUT_MS = 15_000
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
}): SmokeTarget {
  return {
    environment: z.enum(['staging', 'production']).parse(input.environment),
    webUrl: urlSchema.parse(input.webUrl),
    siteUrl: urlSchema.parse(input.siteUrl),
    expectIngest: input.expectIngest,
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

export async function runSmoke(target: SmokeTarget, fetcher: Fetcher): Promise<SmokeCheck[]> {
  return Promise.all([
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

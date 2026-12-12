import { convexTest } from 'convex-test'
import { ConvexError } from 'convex/values'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { internal } from './_generated/api'
import { WEBHOOK_PATH, codeOf } from './inbound'
import {
  ATTACHMENT_ID,
  BODY_TEXT,
  CDN,
  EMAIL_ID,
  OTHER_SECRET,
  OWNER_ADDRESS,
  SENDER_ADDRESS,
  SHORT_SECRET,
  SUBJECT,
  TEST_API_KEY,
  TEST_AUTH_KEY,
  TEST_SECRET,
  attachmentList,
  fakeFetch,
  json,
  receivedEmail,
  receivedEvent,
  signedInit,
  type Route,
} from './inboundFixtures'
import { OWNER, SENDER, inbound } from './mailFixtures'
import { resendEmailIdOf, svixIdOf } from './lib/brand'
import { PUBLIC_HTTP_ROUTES } from './lib/publicAllowlist'
import { MAIL_LIMITS } from './lib/mailLimits'
import { ResendApiError } from './lib/resendApi'
import { nowMs } from './lib/time'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')

function requireSome<T>(value: T | null): T {
  if (value === null) throw new Error('bad fixture')
  return value
}

const emailRoute =
  (body: unknown = receivedEmail()): Route =>
  (url) =>
    url.endsWith(`/emails/receiving/${EMAIL_ID}`) ? json(body) : undefined

const listRoute =
  (body: unknown = attachmentList()): Route =>
  (url) =>
    url.includes(`/emails/receiving/${EMAIL_ID}/attachments`) ? json(body) : undefined

const cdnRoute =
  (respond: () => Response = () => new Response('hello')): Route =>
  (url) =>
    url.startsWith(CDN) ? respond() : undefined

function useResend(routes: readonly Route[]) {
  const fake = fakeFetch(routes)
  vi.stubGlobal('fetch', fake.fetcher)
  return fake
}

function setup() {
  const t = convexTest(schema, modules)
  const settle = () => t.finishAllScheduledFunctions(() => vi.runAllTimers())
  const rows = () =>
    t.run(async (ctx) => ({
      log: await ctx.db.query('webhookLog').collect(),
      messages: await ctx.db.query('messages').collect(),
      attachments: await ctx.db.query('attachments').collect(),
    }))
  return { t, settle, rows }
}

let logs: string[] = []

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('RESEND_WEBHOOK_SECRET', TEST_SECRET)
  vi.stubEnv('RESEND_API_KEY', TEST_API_KEY)
  vi.stubEnv('FLAG_SET_MAIL_INGEST', 'true')
  vi.stubEnv('BETTER_AUTH_SECRET', TEST_AUTH_KEY)
  logs = []
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
    logs.push(String(line))
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function post(t: ReturnType<typeof convexTest>, init: Promise<RequestInit> | RequestInit) {
  return t.fetch(WEBHOOK_PATH, await init)
}

describe('webhook route', () => {
  it('serves the webhook as an allowed POST route', async () => {
    const { default: http } = await import('./http')
    expect(PUBLIC_HTTP_ROUTES).toContain(WEBHOOK_PATH)
    expect(http.getRoutes().filter(([path]) => path === WEBHOOK_PATH)).toEqual([
      [WEBHOOK_PATH, 'POST', expect.anything()],
    ])
  })

  it('accepts only POST', async () => {
    const { t } = setup()
    expect((await t.fetch(WEBHOOK_PATH, { method: 'GET' })).status).toBe(404)
  })
})

describe('webhook signature check', () => {
  it('refuses an unsigned request with a generic 401 and stores nothing', async () => {
    const { t, rows } = setup()
    const response = await post(t, { method: 'POST', body: receivedEvent() })
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('Unauthorized')
    expect((await rows()).log).toHaveLength(0)
  })

  it('refuses a request signed with another secret', async () => {
    const { t } = setup()
    const response = await post(t, signedInit(receivedEvent(), { secret: OTHER_SECRET }))
    expect(response.status).toBe(401)
  })

  it('refuses a body that changed after signing', async () => {
    const { t } = setup()
    const init = await signedInit(receivedEvent())
    const response = await post(t, { ...init, body: receivedEvent('em_other') })
    expect(response.status).toBe(401)
  })

  it('refuses an old and a future timestamp', async () => {
    const { t } = setup()
    const now = Math.floor(nowMs() / 1000)
    const window = MAIL_LIMITS.webhookToleranceSeconds
    for (const timestamp of [now - window - 1, now + window + 1]) {
      expect((await post(t, signedInit(receivedEvent(), { timestamp }))).status).toBe(401)
    }
  })

  it('answers 500 when the secret is missing or not valid', async () => {
    const { t } = setup()
    vi.stubEnv('RESEND_WEBHOOK_SECRET', '')
    expect((await post(t, signedInit(receivedEvent()))).status).toBe(500)
    vi.stubEnv('RESEND_WEBHOOK_SECRET', SHORT_SECRET)
    expect((await post(t, signedInit(receivedEvent()))).status).toBe(500)
  })

  it('answers 500 when the environment does not parse', async () => {
    const { t } = setup()
    vi.stubEnv('ALLOWED_EMAIL', 'not-an-address')
    expect((await post(t, signedInit(receivedEvent()))).status).toBe(500)
  })
})

describe('webhook limits and kill switch', () => {
  it('answers 503 when ingest is off, so Resend retries later', async () => {
    const { t, rows } = setup()
    vi.stubEnv('FLAG_SET_MAIL_INGEST', '')
    expect((await post(t, signedInit(receivedEvent()))).status).toBe(503)
    vi.stubEnv('FLAG_SET_MAIL_INGEST', 'true')
    vi.stubEnv('FLAG_KILL_MAIL_INGEST', '1')
    expect((await post(t, signedInit(receivedEvent()))).status).toBe(503)
    expect((await rows()).log).toHaveLength(0)
  })

  it('refuses a body over the size limit by header and by length', async () => {
    const { t } = setup()
    const big = 'x'.repeat(MAIL_LIMITS.webhookBodyBytes + 1)
    const init = await signedInit(big)
    expect((await post(t, init)).status).toBe(413)
    const declared = await signedInit(receivedEvent())
    const headers = new Headers(declared.headers)
    headers.set('content-length', String(big.length))
    expect((await post(t, { ...declared, headers })).status).toBe(413)
  })

  it('answers 429 when the webhook log holds the limit for the last minute', async () => {
    const { t } = setup()
    useResend([])
    await t.run(async (ctx) => {
      for (let index = 0; index < MAIL_LIMITS.webhookClaimsPerMinute; index += 1) {
        await ctx.db.insert('webhookLog', {
          svixId: requireSome(svixIdOf(`msg_fill_${index}`)),
          eventType: 'email.received',
          receivedAt: nowMs(),
          status: 'processed',
        })
      }
    })
    expect((await post(t, signedInit(receivedEvent(), { id: 'msg_late' }))).status).toBe(429)
  })
})

describe('webhook payloads', () => {
  it('answers 400 for a signed body that is not a valid event', async () => {
    const { t, rows } = setup()
    for (const body of ['not json', '{"type":"email.received","data":{}}', 'ÿ']) {
      expect((await post(t, signedInit(body))).status).toBe(400)
    }
    const bad = await signedInit(receivedEvent(), { id: 'has space' })
    expect((await post(t, bad)).status).toBe(400)
    expect((await rows()).log).toHaveLength(0)
  })

  it('accepts and ignores another event type', async () => {
    const { t, rows } = setup()
    const response = await post(t, signedInit(receivedEvent(EMAIL_ID, 'email.opened')))
    expect(response.status).toBe(200)
    expect((await rows()).log).toHaveLength(0)
  })
})

describe('delivery events', () => {
  async function outgoing(t: ReturnType<typeof convexTest>) {
    const stored = await t.mutation(internal.ingest.storeMessage, {
      ...inbound('out'),
      direction: 'outbound',
      from: OWNER,
      to: [SENDER],
      resendEmailId: requireSome(resendEmailIdOf(EMAIL_ID)),
    })
    await t.run((ctx) => ctx.db.patch(stored.messageDocId, { deliveryStatus: 'sent' }))
    return stored.messageDocId
  }

  function deliveryEvent(type: string, tags?: unknown, emailId = EMAIL_ID): string {
    return JSON.stringify({
      type,
      data: { email_id: emailId, ...(tags === undefined ? {} : { tags }) },
    })
  }

  it('moves the status of the sent message forward and logs the event once', async () => {
    const { t, rows } = setup()
    const id = await outgoing(t)
    const init = await signedInit(deliveryEvent('email.delivered'), { id: 'msg_d1' })
    expect((await post(t, init)).status).toBe(200)
    expect((await post(t, init)).status).toBe(200)
    expect((await post(t, signedInit(deliveryEvent('email.sent'), { id: 'msg_d2' }))).status).toBe(
      200,
    )
    const { log, messages } = await rows()
    expect(messages.find((row) => row._id === id)?.deliveryStatus).toBe('delivered')
    expect(log.map((row) => row.status)).toEqual(['processed', 'processed'])
    expect(logs.join('\n')).not.toMatch(/@/)
  })

  it('finds the message by its tag when the event has another email id', async () => {
    const { t, rows } = setup()
    const id = await outgoing(t)
    const body = deliveryEvent('email.bounced', { message: id }, 'em_other')
    expect((await post(t, signedInit(body))).status).toBe(200)
    expect((await rows()).messages.find((row) => row._id === id)?.deliveryStatus).toBe('bounced')
  })

  it('logs an event for an unknown message as failed and changes nothing', async () => {
    const { t, rows } = setup()
    const body = deliveryEvent('email.delivered', undefined, 'em_unknown')
    expect((await post(t, signedInit(body))).status).toBe(200)
    const { log, messages } = await rows()
    expect(messages).toHaveLength(0)
    expect(log).toMatchObject([{ status: 'failed', errorCode: 'NO_MESSAGE' }])
  })
})

describe('received mail flow', () => {
  it('stores the message, copies the attachment and logs no personal data', async () => {
    const { t, settle, rows } = setup()
    const fake = useResend([emailRoute(), listRoute(), cdnRoute()])
    const response = await post(t, signedInit(receivedEvent()))
    expect(response.status).toBe(200)
    await settle()
    const state = await rows()
    expect(state.log).toMatchObject([{ status: 'processed', resendEmailId: EMAIL_ID }])
    expect(state.messages).toMatchObject([
      {
        messageId: 'fixture-1@example.test',
        from: SENDER_ADDRESS,
        to: [OWNER_ADDRESS],
        subject: SUBJECT,
        bodyText: BODY_TEXT,
        folder: 'inbox',
        resendEmailId: EMAIL_ID,
      },
    ])
    expect(state.attachments).toMatchObject([
      { status: 'stored', resendAttachmentId: ATTACHMENT_ID },
    ])
    const storageId = state.attachments[0]?.storageId
    if (storageId === undefined) throw new Error('stored file expected')
    const text = await t.run(async (ctx) => (await ctx.storage.get(storageId))?.text())
    expect(text).toBe('hello')
    expect(fake.calls.every((url) => !url.includes('@'))).toBe(true)
    const output = logs.join('\n')
    expect(output).toContain('"wide_event":1')
    for (const secret of [SENDER_ADDRESS, OWNER_ADDRESS, SUBJECT, BODY_TEXT, TEST_SECRET]) {
      expect(output).not.toContain(secret)
    }
  })

  it('does the work once when Resend sends the same svix-id again', async () => {
    const { t, settle, rows } = setup()
    const fake = useResend([emailRoute(), listRoute(), cdnRoute()])
    const init = await signedInit(receivedEvent())
    expect((await post(t, init)).status).toBe(200)
    await settle()
    expect((await post(t, init)).status).toBe(200)
    await settle()
    const state = await rows()
    expect(state.log).toHaveLength(1)
    expect(state.messages).toHaveLength(1)
    expect(fake.calls.filter((url) => url.endsWith(`/receiving/${EMAIL_ID}`))).toHaveLength(1)
  })

  it('stores one message when two events carry the same mail', async () => {
    const { t, settle, rows } = setup()
    useResend([
      emailRoute(receivedEmail({ text: 'x'.repeat(MAIL_LIMITS.inlineBodyBytes + 1) })),
      listRoute(),
      cdnRoute(),
    ])
    await post(t, signedInit(receivedEvent(), { id: 'msg_a' }))
    await post(t, signedInit(receivedEvent(), { id: 'msg_b' }))
    await settle()
    const state = await rows()
    expect(state.log).toHaveLength(2)
    expect(state.messages).toHaveLength(1)
    expect(state.messages[0]?.bodyTextFile).toBeDefined()
    const files = await t.run((ctx) => ctx.db.system.query('_storage').collect())
    expect(files).toHaveLength(2)
  })

  it('records a failure code when Resend does not return the mail', async () => {
    const { t, settle, rows } = setup()
    useResend([])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).log).toMatchObject([{ status: 'failed', errorCode: 'RESEND_HTTP_404' }])
  })

  it('records a failure code for a mail that does not parse or a missing key', async () => {
    const { t, settle, rows } = setup()
    useResend([emailRoute(receivedEmail({ from: 42 }))])
    await post(t, signedInit(receivedEvent(), { id: 'msg_a' }))
    await settle()
    vi.stubEnv('RESEND_API_KEY', '')
    await post(t, signedInit(receivedEvent(), { id: 'msg_b' }))
    await settle()
    const codes = (await rows()).log.map((row) => row.errorCode)
    expect(codes).toEqual(['BAD_EMAIL', 'NO_API_KEY'])
  })

  it('stops a scheduled job when the owner turns ingest off', async () => {
    const { t, rows } = setup()
    useResend([emailRoute()])
    await post(t, signedInit(receivedEvent()))
    vi.stubEnv('FLAG_KILL_MAIL_INGEST', '1')
    await t.finishAllScheduledFunctions(() => vi.runAllTimers())
    vi.stubEnv('ALLOWED_EMAIL', 'not-an-address')
    await t.action(internal.inbound.processReceivedEmail, {
      emailId: requireSome(resendEmailIdOf(EMAIL_ID)),
    })
    const state = await rows()
    expect(state.log).toMatchObject([{ status: 'failed', errorCode: 'INGEST_OFF' }])
    expect(state.messages).toHaveLength(0)
  })
})

describe('attachment copy', () => {
  it('gets a fresh list and retries when a link expired', async () => {
    const { t, settle, rows } = setup()
    let downloads = 0
    const fake = useResend([
      emailRoute(),
      listRoute(),
      cdnRoute(() => {
        downloads += 1
        return downloads === 1 ? new Response('expired', { status: 403 }) : new Response('ok')
      }),
    ])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'stored' }])
    expect(fake.calls.filter((url) => url.includes('/attachments'))).toHaveLength(2)
  })

  it('marks the copy failed after the last attempt', async () => {
    const { t, settle, rows } = setup()
    const fake = useResend([emailRoute(), cdnRoute()])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'failed' }])
    expect(fake.calls.filter((url) => url.includes('/attachments'))).toHaveLength(
      MAIL_LIMITS.attachmentCopyAttempts,
    )
  })

  it('marks the copy failed when the list shows a file over the limit', async () => {
    const { t, settle, rows } = setup()
    const fake = useResend([
      emailRoute(),
      listRoute(attachmentList(MAIL_LIMITS.attachmentBytes + 1)),
      cdnRoute(),
    ])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'failed' }])
    expect(fake.calls.some((url) => url.startsWith(CDN))).toBe(false)
  })

  it('marks the copy failed when the attachment is not in the list', async () => {
    const { t, settle, rows } = setup()
    useResend([emailRoute(), listRoute(attachmentList(5, 'other')), cdnRoute()])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'failed' }])
  })

  it('marks the copy failed when the download is bigger than the limit', async () => {
    const { t, settle, rows } = setup()
    const tooBig = () =>
      new Response('x', { headers: { 'content-length': String(MAIL_LIMITS.attachmentBytes + 1) } })
    useResend([emailRoute(), listRoute(), cdnRoute(tooBig)])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'failed' }])
  })

  it('retries when the download throws', async () => {
    const { t, settle, rows } = setup()
    let calls = 0
    useResend([
      emailRoute(),
      listRoute(),
      (url) => {
        if (!url.startsWith(CDN)) return undefined
        calls += 1
        if (calls === 1) throw new TypeError('network')
        return new Response('ok')
      },
    ])
    await post(t, signedInit(receivedEvent()))
    await settle()
    expect((await rows()).attachments).toMatchObject([{ status: 'stored' }])
  })
})

describe('daily reconcile', () => {
  it('fetches received mail that has no message yet', async () => {
    const { t, settle, rows } = setup()
    useResend([
      (url) =>
        url.includes('/emails/receiving?limit=') ? json({ data: [{ id: EMAIL_ID }] }) : undefined,
      emailRoute(receivedEmail({ attachments: [] })),
    ])
    await t.action(internal.inbound.reconcileReceived, {})
    await settle()
    await t.action(internal.inbound.reconcileReceived, {})
    await settle()
    const state = await rows()
    expect(state.messages).toHaveLength(1)
    expect(state.log).toHaveLength(0)
  })

  it('skips the run when ingest is off or the key is missing', async () => {
    const { t, rows } = setup()
    const fake = useResend([])
    vi.stubEnv('FLAG_KILL_MAIL_INGEST', '1')
    await t.action(internal.inbound.reconcileReceived, {})
    vi.stubEnv('FLAG_KILL_MAIL_INGEST', '')
    vi.stubEnv('RESEND_API_KEY', '')
    await t.action(internal.inbound.reconcileReceived, {})
    expect(fake.calls).toEqual([])
    expect((await rows()).messages).toHaveLength(0)
  })
})

describe('codeOf', () => {
  it('turns an error into a short code without its message', () => {
    expect(codeOf(new ResendApiError('RESEND_HTTP_500'))).toBe('RESEND_HTTP_500')
    expect(codeOf(new ConvexError({ code: 'SUBJECT_TOO_LONG' }))).toBe('SUBJECT_TOO_LONG')
    expect(codeOf(new ConvexError('plain'))).toBe('INGEST_FAILED')
    expect(codeOf(new TypeError('network failure'))).toBe('INGEST_FAILED')
  })
})

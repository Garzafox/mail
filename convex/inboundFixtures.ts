import { nowMs } from './lib/time'
import { signSvix } from './rules/svixSignature'

export const TEST_SECRET = `whsec_${btoa('fixture-key-for-tests-only-32b!!')}`
export const OTHER_SECRET = `whsec_${btoa('another-fixture-key-for-tests!!!')}`
export const SHORT_SECRET = `whsec_${btoa('short')}`
export const TEST_API_KEY = `test_${btoa('fixture-resend-api-key')}`
export const TEST_AUTH_KEY = `test_${btoa('fixture-better-auth-key-0123456789abcdef')}`
export const EMAIL_ID = 'em_fixture_1'
export const ATTACHMENT_ID = 'att_fixture_1'
export const SENDER_ADDRESS = 'sender@example.test'
export const OWNER_ADDRESS = 'owner@example.test'
export const SUBJECT = 'Fixture subject line'
export const BODY_TEXT = 'Fixture body text'
export const CDN = 'https://cdn.example.test'

export function receivedEvent(emailId = EMAIL_ID, type = 'email.received'): string {
  return JSON.stringify({
    type,
    created_at: '2026-12-11T10:00:00.000Z',
    data: {
      email_id: emailId,
      from: `Sender <${SENDER_ADDRESS}>`,
      to: [OWNER_ADDRESS],
      subject: SUBJECT,
      attachments: [],
    },
  })
}

export type SignOptions = { id?: string; timestamp?: number; secret?: string }

export async function signedInit(body: string, options: SignOptions = {}): Promise<RequestInit> {
  const id = options.id ?? 'msg_fixture_1'
  const timestamp = String(options.timestamp ?? Math.floor(nowMs() / 1000))
  const signature = await signSvix(
    options.secret ?? TEST_SECRET,
    id,
    timestamp,
    new TextEncoder().encode(body),
  )
  return {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      'svix-id': id,
      'svix-timestamp': timestamp,
      'svix-signature': signature,
    },
  }
}

export function receivedEmail(extra: Record<string, unknown> = {}) {
  return {
    object: 'email',
    id: EMAIL_ID,
    from: `Sender <${SENDER_ADDRESS}>`,
    to: [OWNER_ADDRESS],
    cc: [],
    bcc: [],
    subject: SUBJECT,
    html: `<p>${BODY_TEXT}</p>`,
    text: BODY_TEXT,
    message_id: '<fixture-1@example.test>',
    created_at: '2026-12-11T10:00:00.000Z',
    headers: { 'message-id': '<fixture-1@example.test>' },
    attachments: [
      {
        id: ATTACHMENT_ID,
        filename: 'notes.txt',
        content_type: 'text/plain',
        content_id: null,
        size: 5,
      },
    ],
    ...extra,
  }
}

export function attachmentList(size = 5, id = ATTACHMENT_ID) {
  return {
    object: 'list',
    has_more: false,
    data: [
      {
        id,
        filename: 'notes.txt',
        content_type: 'text/plain',
        content_disposition: 'attachment',
        content_id: null,
        size,
        download_url: `${CDN}/${id}`,
        expires_at: '2026-12-11T11:00:00.000Z',
      },
    ],
  }
}

export type Route = (url: string) => Response | undefined

export function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export function fakeFetch(routes: readonly Route[]) {
  const calls: string[] = []
  const fetcher = (input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    calls.push(url)
    for (const route of routes) {
      const response = route(url)
      if (response !== undefined) return Promise.resolve(response)
    }
    return Promise.resolve(new Response('not found', { status: 404 }))
  }
  return { fetcher, calls }
}

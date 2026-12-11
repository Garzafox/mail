import { describe, expect, it, vi } from 'vitest'
import { OWNER, SENDER } from '../mailFixtures'
import {
  bytesToBase64,
  postEmail,
  RESEND_EMAILS_URL,
  type Fetch,
  type SendRequest,
} from './resendSend'

const REQUEST: SendRequest = {
  from: OWNER,
  to: [SENDER],
  cc: [],
  bcc: [],
  subject: 'Hi',
  text: 'Body',
  headers: { 'In-Reply-To': '<a@example.test>' },
  attachments: [],
  tags: [{ name: 'message', value: 'abc' }],
}

function respond(status: number, body: unknown): Fetch {
  return vi.fn<Fetch>(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
}

describe('postEmail', () => {
  it('posts JSON with the Idempotency-Key and the bearer key', async () => {
    const fake = respond(200, { id: 'em_1' })
    await expect(postEmail('key', 'send/1', REQUEST, fake)).resolves.toEqual({
      kind: 'sent',
      id: 'em_1',
    })
    const [url, init] = vi.mocked(fake).mock.calls[0] ?? []
    expect(url).toBe(RESEND_EMAILS_URL)
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({
      Authorization: 'Bearer key',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'send/1',
    })
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : 'null')).toEqual(
      JSON.parse(JSON.stringify(REQUEST)),
    )
  })

  it.each([
    [429, {}, 'retry', 'RESEND_HTTP_429'],
    [500, {}, 'retry', 'RESEND_HTTP_500'],
    [409, { name: 'concurrent_idempotent_requests' }, 'retry', 'RESEND_CONCURRENT'],
    [409, { name: 'invalid_idempotent_request' }, 'rejected', 'RESEND_HTTP_409'],
    [422, { name: 'validation_error' }, 'rejected', 'RESEND_HTTP_422'],
    [403, 'not json', 'rejected', 'RESEND_HTTP_403'],
    [200, { nope: true }, 'retry', 'RESEND_BAD_RESPONSE'],
  ])('maps status %i to %s', async (status, body, kind, code) => {
    await expect(postEmail('key', 'k', REQUEST, respond(status, body))).resolves.toEqual({
      kind,
      code,
    })
  })

  it('retries after a network error', async () => {
    const fake: Fetch = () => Promise.reject(new Error('offline'))
    await expect(postEmail('key', 'k', REQUEST, fake)).resolves.toEqual({
      kind: 'retry',
      code: 'RESEND_NETWORK',
    })
  })

  it('refuses an empty or too long idempotency key without a call', async () => {
    const fake = respond(200, { id: 'x' })
    await expect(postEmail('key', '', REQUEST, fake)).resolves.toMatchObject({ kind: 'rejected' })
    await expect(postEmail('key', 'k'.repeat(257), REQUEST, fake)).resolves.toMatchObject({
      kind: 'rejected',
    })
    expect(fake).not.toHaveBeenCalled()
  })
})

describe('bytesToBase64', () => {
  it('encodes small and large buffers', () => {
    expect(bytesToBase64(new TextEncoder().encode('Resend'))).toBe('UmVzZW5k')
    const big = new Uint8Array(100_000).fill(65)
    expect(atob(bytesToBase64(big))).toHaveLength(100_000)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { resendEmailIdOf } from './brand'
import {
  RESEND_API,
  ResendApiError,
  downloadLimited,
  getReceivedEmail,
  listReceivedAttachments,
  listReceivedEmails,
} from './resendApi'

const ID = resendEmailIdOf('em_1')

function stubFetch(response: Response) {
  const fetcher = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(response))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

function streamOf(chunks: readonly number[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size).fill(7))
      controller.close()
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Resend API calls', () => {
  it('sends the key as a bearer token and returns the JSON', async () => {
    if (ID === null) throw new Error('bad id')
    const fetcher = stubFetch(new Response('{"id":"em_1"}', { status: 200 }))
    expect(await getReceivedEmail('re_test', ID)).toEqual({ id: 'em_1' })
    expect(fetcher.mock.calls[0]?.[0]).toBe(`${RESEND_API}/emails/receiving/em_1`)
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer re_test' })
  })

  it('builds the list paths with a limit', async () => {
    if (ID === null) throw new Error('bad id')
    const fetcher = stubFetch(new Response('{}'))
    await listReceivedAttachments('re_test', ID, 20)
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      `${RESEND_API}/emails/receiving/em_1/attachments?limit=20`,
    )
    const second = stubFetch(new Response('{}'))
    await listReceivedEmails('re_test', 100)
    expect(second.mock.calls[0]?.[0]).toBe(`${RESEND_API}/emails/receiving?limit=100`)
  })

  it('throws a short code on an HTTP error and on bad JSON', async () => {
    stubFetch(new Response('nope', { status: 404 }))
    await expect(listReceivedEmails('re_test', 1)).rejects.toMatchObject({
      code: 'RESEND_HTTP_404',
    })
    stubFetch(new Response('not json'))
    await expect(listReceivedEmails('re_test', 1)).rejects.toBeInstanceOf(ResendApiError)
  })
})

describe('downloadLimited', () => {
  it('returns the bytes of a small file', async () => {
    stubFetch(new Response(streamOf([3, 4])))
    const result = await downloadLimited('https://cdn.example.test/a', 10)
    expect(result.ok && result.bytes.length).toBe(7)
  })

  it('refuses a file whose declared size is too big', async () => {
    stubFetch(new Response(streamOf([1]), { headers: { 'content-length': '11' } }))
    expect(await downloadLimited('https://cdn.example.test/a', 10)).toEqual({
      ok: false,
      reason: 'too_big',
    })
  })

  it('stops reading a stream that grows past the limit', async () => {
    stubFetch(new Response(streamOf([6, 6, 6])))
    expect(await downloadLimited('https://cdn.example.test/a', 10)).toEqual({
      ok: false,
      reason: 'too_big',
    })
  })

  it('reports an HTTP error, for example an expired link', async () => {
    stubFetch(new Response('expired', { status: 403 }))
    expect(await downloadLimited('https://cdn.example.test/a', 10)).toEqual({
      ok: false,
      reason: 'http_error',
    })
    stubFetch(new Response(null, { status: 200 }))
    expect(await downloadLimited('https://cdn.example.test/a', 10)).toEqual({
      ok: false,
      reason: 'http_error',
    })
  })
})

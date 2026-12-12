import { describe, expect, it, vi } from 'vitest'
import {
  attachmentUrl,
  bodyUrl,
  DownloadError,
  fetchAttachment,
  fetchBody,
  saveBlob,
} from './download.ts'

const SITE = 'https://a.convex.site'

describe('attachmentUrl', () => {
  it('builds the url with an encoded id', () => {
    expect(attachmentUrl(SITE, 'a b')).toBe('https://a.convex.site/attachment?id=a+b')
  })
})

describe('fetchAttachment', () => {
  it('sends the token in the authorization header and no cookies', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('data')))
    const blob = await fetchAttachment(SITE, 'x1', 'tok', fetchFn)
    expect(await blob.text()).toBe('data')
    expect(fetchFn).toHaveBeenCalledWith('https://a.convex.site/attachment?id=x1', {
      headers: { authorization: 'Bearer tok' },
      credentials: 'omit',
    })
  })

  it('refuses without a site url, without a token and on a bad status', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response(null, { status: 403 })))
    await expect(fetchAttachment(undefined, 'x', 't', fetchFn)).rejects.toThrow('NO_SITE_URL')
    await expect(fetchAttachment(SITE, 'x', null, fetchFn)).rejects.toThrow('NO_SESSION')
    await expect(fetchAttachment(SITE, 'x', 't', fetchFn)).rejects.toBeInstanceOf(DownloadError)
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
})

describe('fetchBody', () => {
  it('asks the body route for one part with the token and no cookies', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('text')))
    const request = { siteUrl: SITE, messageId: 'm 1', part: 'html', token: 'tok' } as const
    expect(bodyUrl(SITE, 'm 1', 'html')).toBe('https://a.convex.site/body?id=m+1&part=html')
    expect(await fetchBody(request, fetchFn)).toBe('text')
    expect(fetchFn).toHaveBeenCalledWith('https://a.convex.site/body?id=m+1&part=html', {
      headers: { authorization: 'Bearer tok' },
      credentials: 'omit',
    })
  })

  it('refuses without a site url and without a token', async () => {
    const fetchFn = vi.fn()
    const request = { siteUrl: SITE, messageId: 'm', part: 'text', token: 't' } as const
    await expect(fetchBody({ ...request, siteUrl: undefined }, fetchFn)).rejects.toThrow(
      'NO_SITE_URL',
    )
    await expect(fetchBody({ ...request, token: null }, fetchFn)).rejects.toThrow('NO_SESSION')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('saveBlob', () => {
  it('clicks a temporary download link and cleans up', () => {
    const revoke = vi.fn()
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = revoke
    const click = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click)
    saveBlob(new Blob(['x']), 'a.txt')
    expect(click).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:x')
    expect(document.querySelector('a[download]')).toBeNull()
  })
})

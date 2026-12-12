export class DownloadError extends Error {
  constructor(reason: 'NO_SESSION' | 'REFUSED' | 'NO_SITE_URL') {
    super(reason)
    this.name = 'DownloadError'
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export function attachmentUrl(siteUrl: string, id: string): string {
  const url = new URL('/attachment', siteUrl)
  url.searchParams.set('id', id)
  return url.toString()
}

export type BodyPart = 'text' | 'html'

export function bodyUrl(siteUrl: string, messageId: string, part: BodyPart): string {
  const url = new URL('/body', siteUrl)
  url.searchParams.set('id', messageId)
  url.searchParams.set('part', part)
  return url.toString()
}

async function fetchAuthorized(
  url: string | null,
  token: string | null,
  fetchFn: Fetch,
  signal?: AbortSignal,
): Promise<Response> {
  if (url === null) throw new DownloadError('NO_SITE_URL')
  if (!token) throw new DownloadError('NO_SESSION')
  const response = await fetchFn(url, {
    headers: { authorization: `Bearer ${token}` },
    credentials: 'omit',
    ...(signal === undefined ? {} : { signal }),
  })
  if (!response.ok) throw new DownloadError('REFUSED')
  return response
}

export async function fetchAttachment(
  siteUrl: string | undefined,
  id: string,
  token: string | null,
  fetchFn: Fetch = fetch,
): Promise<Blob> {
  const url = siteUrl === undefined ? null : attachmentUrl(siteUrl, id)
  return (await fetchAuthorized(url, token, fetchFn)).blob()
}

export type BodyRequest = Readonly<{
  siteUrl: string | undefined
  messageId: string
  part: BodyPart
  token: string | null
  signal?: AbortSignal
}>

export async function fetchBody(request: BodyRequest, fetchFn: Fetch = fetch): Promise<string> {
  const { siteUrl, messageId, part, token, signal } = request
  const url = siteUrl === undefined ? null : bodyUrl(siteUrl, messageId, part)
  return (await fetchAuthorized(url, token, fetchFn, signal)).text()
}

export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(href)
}

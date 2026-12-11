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

export async function fetchAttachment(
  siteUrl: string | undefined,
  id: string,
  token: string | null,
  fetchFn: Fetch = fetch,
): Promise<Blob> {
  if (siteUrl === undefined) throw new DownloadError('NO_SITE_URL')
  if (!token) throw new DownloadError('NO_SESSION')
  const response = await fetchFn(attachmentUrl(siteUrl, id), {
    headers: { authorization: `Bearer ${token}` },
    credentials: 'omit',
  })
  if (!response.ok) throw new DownloadError('REFUSED')
  return response.blob()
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

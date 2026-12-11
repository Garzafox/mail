import type { ResendEmailId } from './brand'

export const RESEND_API = 'https://api.resend.com'

export class ResendApiError extends Error {
  readonly code: string

  constructor(code: string) {
    super(code)
    this.name = 'ResendApiError'
    this.code = code
  }
}

async function getJson(apiKey: string, path: string): Promise<unknown> {
  const response = await fetch(`${RESEND_API}${path}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
  })
  if (!response.ok) throw new ResendApiError(`RESEND_HTTP_${response.status}`)
  try {
    const json: unknown = await response.json()
    return json
  } catch {
    throw new ResendApiError('RESEND_BAD_JSON')
  }
}

export function getReceivedEmail(apiKey: string, emailId: ResendEmailId): Promise<unknown> {
  return getJson(apiKey, `/emails/receiving/${encodeURIComponent(emailId)}`)
}

export function listReceivedAttachments(
  apiKey: string,
  emailId: ResendEmailId,
  limit: number,
): Promise<unknown> {
  return getJson(
    apiKey,
    `/emails/receiving/${encodeURIComponent(emailId)}/attachments?limit=${limit}`,
  )
}

export function listReceivedEmails(apiKey: string, limit: number): Promise<unknown> {
  return getJson(apiKey, `/emails/receiving?limit=${limit}`)
}

export type Download =
  { ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; reason: 'too_big' | 'http_error' }

function declaredTooBig(response: Response, maxBytes: number): boolean {
  const declared = Number(response.headers.get('content-length') ?? '0')
  return Number.isFinite(declared) && declared > maxBytes
}

async function readLimited(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

export async function downloadLimited(url: string, maxBytes: number): Promise<Download> {
  const response = await fetch(url)
  if (!response.ok || response.body === null) return { ok: false, reason: 'http_error' }
  if (declaredTooBig(response, maxBytes)) {
    await response.body.cancel()
    return { ok: false, reason: 'too_big' }
  }
  const bytes = await readLimited(response.body, maxBytes)
  return bytes === null ? { ok: false, reason: 'too_big' } : { ok: true, bytes }
}

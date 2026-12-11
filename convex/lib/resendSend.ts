import { resendEmailIdOf, type Email, type ResendEmailId } from './brand'

export const RESEND_EMAILS_URL = 'https://api.resend.com/emails'

export type OutgoingAttachment = Readonly<{
  filename: string
  content: string
  content_type: string
}>

export type SendRequest = Readonly<{
  from: Email
  to: readonly Email[]
  cc: readonly Email[]
  bcc: readonly Email[]
  subject: string
  text: string
  headers: Readonly<Record<string, string>>
  attachments: readonly OutgoingAttachment[]
  tags: readonly Readonly<{ name: string; value: string }>[]
}>

export type SendResult =
  | Readonly<{ kind: 'sent'; id: ResendEmailId }>
  | Readonly<{ kind: 'retry'; code: string }>
  | Readonly<{ kind: 'rejected'; code: string }>

export type Fetch = (input: string, init: RequestInit) => Promise<Response>

const BASE64_CHUNK = 0x8000
const MAX_IDEMPOTENCY_KEY = 256

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK))
  }
  return btoa(binary)
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const json: unknown = await response.json()
    return json
  } catch {
    return null
  }
}

function fieldOf(json: unknown, key: string): unknown {
  if (typeof json !== 'object' || json === null || !(key in json)) return undefined
  return Object.getOwnPropertyDescriptor(json, key)?.value
}

export async function classifyResponse(response: Response): Promise<SendResult> {
  const json = await readJson(response)
  if (response.ok) {
    const id = resendEmailIdOf(fieldOf(json, 'id'))
    return id === null ? { kind: 'retry', code: 'RESEND_BAD_RESPONSE' } : { kind: 'sent', id }
  }
  const name = fieldOf(json, 'name')
  if (response.status === 409 && name === 'concurrent_idempotent_requests') {
    return { kind: 'retry', code: 'RESEND_CONCURRENT' }
  }
  const code = `RESEND_HTTP_${response.status}`
  if (response.status === 429 || response.status >= 500) return { kind: 'retry', code }
  return { kind: 'rejected', code }
}

export async function postEmail(
  apiKey: string,
  idempotencyKey: string,
  request: SendRequest,
  fetchImpl: Fetch = fetch,
): Promise<SendResult> {
  if (idempotencyKey.length === 0 || idempotencyKey.length > MAX_IDEMPOTENCY_KEY) {
    return { kind: 'rejected', code: 'BAD_IDEMPOTENCY_KEY' }
  }
  let response: Response
  try {
    response = await fetchImpl(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(request),
    })
  } catch {
    return { kind: 'retry', code: 'RESEND_NETWORK' }
  }
  return classifyResponse(response)
}

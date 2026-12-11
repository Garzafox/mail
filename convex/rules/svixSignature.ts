export type SvixHeaders = {
  id: string | null
  timestamp: string | null
  signature: string | null
}

export type SvixFailure =
  'missing_headers' | 'bad_timestamp' | 'stale_timestamp' | 'bad_secret' | 'no_match'

export type SvixResult = { ok: true; id: string } | { ok: false; reason: SvixFailure }

export type SvixCheck = {
  secret: string
  headers: SvixHeaders
  body: Uint8Array
  nowSeconds: number
  toleranceSeconds: number
}

const SECRET_PREFIX = 'whsec_'
const TIMESTAMP = /^\d{1,12}$/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_SIGNATURES = 10
const MAX_HEADER_CHARS = 2048

function decodeBase64(text: string): Uint8Array<ArrayBuffer> | null {
  if (!BASE64.test(text) || text.length % 4 !== 0) return null
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function secretBytes(secret: string): Uint8Array<ArrayBuffer> | null {
  const raw = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : secret
  const bytes = decodeBase64(raw)
  return bytes === null || bytes.length < 16 ? null : bytes
}

function v1Signatures(header: string): Uint8Array<ArrayBuffer>[] {
  return header
    .split(' ')
    .slice(0, MAX_SIGNATURES)
    .flatMap((part) => {
      const [version, value] = part.split(',')
      if (version !== 'v1' || value === undefined) return []
      const bytes = decodeBase64(value)
      return bytes === null ? [] : [bytes]
    })
}

function signedContent(id: string, timestamp: string, body: Uint8Array): Uint8Array<ArrayBuffer> {
  const prefix = new TextEncoder().encode(`${id}.${timestamp}.`)
  const content = new Uint8Array(prefix.length + body.length)
  content.set(prefix, 0)
  content.set(body, prefix.length)
  return content
}

function presentHeaders(headers: SvixHeaders) {
  const { id, timestamp, signature } = headers
  if (id === null || timestamp === null || signature === null) return null
  if (id === '' || [id, timestamp, signature].some((value) => value.length > MAX_HEADER_CHARS))
    return null
  return { id, timestamp, signature }
}

export async function verifySvix(check: SvixCheck): Promise<SvixResult> {
  const headers = presentHeaders(check.headers)
  if (headers === null) return { ok: false, reason: 'missing_headers' }
  if (!TIMESTAMP.test(headers.timestamp)) return { ok: false, reason: 'bad_timestamp' }
  if (Math.abs(check.nowSeconds - Number(headers.timestamp)) > check.toleranceSeconds) {
    return { ok: false, reason: 'stale_timestamp' }
  }
  const keyBytes = secretBytes(check.secret)
  if (keyBytes === null) return { ok: false, reason: 'bad_secret' }
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const content = signedContent(headers.id, headers.timestamp, check.body)
  for (const candidate of v1Signatures(headers.signature)) {
    if (await crypto.subtle.verify('HMAC', key, candidate, content)) {
      return { ok: true, id: headers.id }
    }
  }
  return { ok: false, reason: 'no_match' }
}

export async function signSvix(
  secret: string,
  id: string,
  timestamp: string,
  body: Uint8Array,
): Promise<string> {
  const keyBytes = secretBytes(secret)
  if (keyBytes === null) throw new Error('bad secret')
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, signedContent(id, timestamp, body)),
  )
  return `v1,${btoa(String.fromCharCode(...mac))}`
}

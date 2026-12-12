const SEPARATORS = new Set(['"', '\\', '/', ';'])
const DEL = 0x7f
const SPACE = 0x20
const NON_ASCII = /[^\x20-\x7e]/g
const FALLBACK_NAME = 'attachment'
const NAME_MAX = 255

function isUnsafe(char: string): boolean {
  const code = char.charCodeAt(0)
  return code < SPACE || code === DEL || SEPARATORS.has(char)
}

export function safeFileName(name: string): string {
  const cleaned = Array.from(name, (char) => (isUnsafe(char) ? '_' : char))
    .join('')
    .trim()
    .slice(0, NAME_MAX)
  return cleaned === '' || cleaned === '.' || cleaned === '..' ? FALLBACK_NAME : cleaned
}

export function contentDisposition(name: string): string {
  const safe = safeFileName(name)
  const ascii = safe.replace(NON_ASCII, '_').replace(/%/g, '_')
  const encoded = encodeURIComponent(safe).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}

export function downloadHeaders(name: string, origin: string): Record<string, string> {
  return {
    'content-type': 'application/octet-stream',
    'content-disposition': contentDisposition(name),
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cache-control': 'private, no-store',
    'cross-origin-resource-policy': 'cross-origin',
    'access-control-allow-origin': origin,
    'access-control-expose-headers': 'content-disposition',
    vary: 'origin',
  }
}

export function bodyHeaders(origin: string): Record<string, string> {
  return {
    'content-type': 'text/plain; charset=utf-8',
    'content-disposition': 'attachment; filename="body.txt"',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cache-control': 'private, no-store',
    'cross-origin-resource-policy': 'cross-origin',
    'access-control-allow-origin': origin,
    vary: 'origin',
  }
}

export function preflightHeaders(origin: string): Record<string, string> {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET',
    'access-control-allow-headers': 'authorization',
    'access-control-max-age': '600',
    vary: 'origin',
  }
}

export function originAllowed(requestOrigin: string | null, siteUrl: string): boolean {
  return requestOrigin === siteUrl
}

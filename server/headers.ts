export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
}

export const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'

export function staticRouteRules(): Record<string, { headers: Record<string, string> }> {
  return {
    '/**': { headers: { ...SECURITY_HEADERS } },
    '/assets/**': { headers: { ...SECURITY_HEADERS, 'cache-control': IMMUTABLE_CACHE } },
  }
}

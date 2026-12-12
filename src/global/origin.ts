import { createMiddleware } from '@tanstack/react-start'
import { clientEnv } from './env.ts'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

const FORWARDED_SCHEMES = new Set(['http', 'https'])

function forwardedScheme(request: Request): string | null {
  const first = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  return first !== undefined && FORWARDED_SCHEMES.has(first) ? first : null
}

export function expectedOrigin(request: Request, siteOrigin: string | undefined): string {
  if (siteOrigin !== undefined) return siteOrigin
  const url = new URL(request.url)
  const scheme = forwardedScheme(request)
  return scheme === null ? url.origin : `${scheme}://${url.host}`
}

export function originAllowed(request: Request, siteOrigin: string | undefined): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true
  return request.headers.get('origin') === expectedOrigin(request, siteOrigin)
}

export function refusal(): Response {
  return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } })
}

export const originMiddleware = createMiddleware({ type: 'request' }).server(
  async ({ request, next }) => {
    if (!originAllowed(request, clientEnv.siteOrigin)) return refusal()
    return next()
  },
)

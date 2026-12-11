import { createMiddleware } from '@tanstack/react-start'
import { clientEnv } from './env.ts'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function expectedOrigin(requestUrl: string, siteOrigin: string | undefined): string {
  return siteOrigin ?? new URL(requestUrl).origin
}

export function originAllowed(request: Request, siteOrigin: string | undefined): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true
  return request.headers.get('origin') === expectedOrigin(request.url, siteOrigin)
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

import { createMiddleware } from '@tanstack/react-start'
import { clientEnv } from './env.ts'
import { isLoopbackUrl } from './fakeLoginGuard.ts'
import { FRAME_CSS_HASH } from './mailFrame.ts'

const NONCE_BYTES = 16
const NO_STORE = 'private, no-store'

export function generateNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(NONCE_BYTES))))
}

export function convexHost(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' ? parsed.host : null
  } catch {
    return null
  }
}

export function localConvexOrigins(url: string | undefined, socket: boolean): string[] {
  if (url === undefined || !isLoopbackUrl(url)) return []
  const parsed = new URL(url)
  if (parsed.protocol !== 'http:') return []
  return socket ? [`http://${parsed.host}`, `ws://${parsed.host}`] : [`http://${parsed.host}`]
}

export function buildCsp(
  convexUrl: string | undefined,
  nonce: string,
  convexSiteUrl?: string,
): string {
  const host = convexHost(convexUrl)
  const siteHost = convexHost(convexSiteUrl)
  const connect = [
    "'self'",
    ...(host ? [`https://${host}`, `wss://${host}`] : []),
    ...(siteHost ? [`https://${siteHost}`] : []),
    ...localConvexOrigins(convexUrl, true),
    ...localConvexOrigins(convexSiteUrl, false),
  ]
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", `'nonce-${nonce}'`]],
    ['style-src', ["'self'", `'${FRAME_CSS_HASH}'`]],
    ['img-src', ["'self'", 'data:', 'https:']],
    ['font-src', ["'self'"]],
    ['connect-src', connect],
    ['worker-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ]
  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ')
}

export function applySecurity(
  response: Response,
  convexUrl: string | undefined,
  nonce: string,
  convexSiteUrl?: string,
): Response {
  const secured = new Response(response.body, response)
  secured.headers.set('content-security-policy', buildCsp(convexUrl, nonce, convexSiteUrl))
  if (!secured.headers.has('cache-control')) secured.headers.set('cache-control', NO_STORE)
  return secured
}

export const securityMiddleware = createMiddleware({ type: 'request' }).server(async ({ next }) => {
  const nonce = generateNonce()
  const result = await next({ context: { nonce } })
  return {
    ...result,
    response: applySecurity(result.response, clientEnv.convexUrl, nonce, clientEnv.convexSiteUrl),
  }
})

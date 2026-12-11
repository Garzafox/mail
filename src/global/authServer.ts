import { convexBetterAuthReactStart } from '@convex-dev/better-auth/react-start'
import { type ClientEnv, clientEnv } from './env.ts'

type AuthServer = ReturnType<typeof convexBetterAuthReactStart>

let cached: AuthServer | null | undefined

export function createAuthServer(env: ClientEnv): AuthServer | null {
  if (env.convexUrl === undefined || env.convexSiteUrl === undefined) return null
  return convexBetterAuthReactStart({ convexUrl: env.convexUrl, convexSiteUrl: env.convexSiteUrl })
}

export function authServer(): AuthServer | null {
  cached ??= createAuthServer(clientEnv)
  return cached
}

export async function readToken(server: AuthServer | null = authServer()): Promise<string | null> {
  if (server === null) return null
  try {
    return (await server.getToken()) ?? null
  } catch {
    return null
  }
}

export function proxyAuth(request: Request, server: AuthServer | null = authServer()) {
  if (server === null) return Promise.resolve(new Response('Not Found', { status: 404 }))
  return server.handler(request)
}

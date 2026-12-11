import { describe, expect, it, vi } from 'vitest'
import { authServer, createAuthServer, proxyAuth, readToken } from './authServer.ts'
import { parseClientEnv } from './env.ts'

type Server = NonNullable<ReturnType<typeof createAuthServer>>

function fakeServer(getToken: () => Promise<string | undefined>): Server {
  const server = createAuthServer(
    parseClientEnv({
      VITE_CONVEX_URL: 'https://example.convex.cloud',
      VITE_CONVEX_SITE_URL: 'https://example.convex.site',
    }),
  )
  if (server === null) throw new Error('no server')
  return { ...server, getToken, handler: vi.fn(() => Promise.resolve(new Response('proxied'))) }
}

describe('createAuthServer', () => {
  it('needs both Convex URLs', () => {
    expect(createAuthServer(parseClientEnv({}))).toBeNull()
    expect(
      createAuthServer(parseClientEnv({ VITE_CONVEX_URL: 'https://example.convex.cloud' })),
    ).toBeNull()
  })

  it('is off in the test build', () => {
    expect(authServer()).toBeNull()
  })
})

describe('readToken', () => {
  it('returns null without a server', async () => {
    expect(await readToken(null)).toBeNull()
  })

  it('returns the token or null', async () => {
    expect(await readToken(fakeServer(() => Promise.resolve('jwt')))).toBe('jwt')
    expect(await readToken(fakeServer(() => Promise.resolve(undefined)))).toBeNull()
  })

  it('fails closed when the token request fails', async () => {
    expect(await readToken(fakeServer(() => Promise.reject(new Error('down'))))).toBeNull()
  })
})

describe('proxyAuth', () => {
  it('answers 404 without a server', async () => {
    expect(
      (await proxyAuth(new Request('https://mail.example.test/api/auth/x'), null)).status,
    ).toBe(404)
  })

  it('forwards the request to the server', async () => {
    const server = fakeServer(() => Promise.resolve(undefined))
    const response = await proxyAuth(new Request('https://mail.example.test/api/auth/x'), server)
    expect(await response.text()).toBe('proxied')
  })
})

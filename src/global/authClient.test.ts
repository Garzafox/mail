import { describe, expect, it, vi } from 'vitest'
import {
  fakeSignIn,
  FAKE_LOGIN_URL,
  fetchConvexToken,
  googleSignInUrl,
  SignInStartError,
  signInWithGoogle,
  signOut,
  SignOutError,
} from './authClient.ts'

const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?state=x'

const reply =
  (body: unknown, status = 200) =>
  (_input: string, _init?: RequestInit) =>
    Promise.resolve(Response.json(body, { status }))

describe('googleSignInUrl', () => {
  it('asks the server to start a Google sign-in on the same origin', async () => {
    const fetchFn = vi.fn(reply({ url: GOOGLE, redirect: true }))
    expect(await googleSignInUrl(fetchFn)).toBe(GOOGLE)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe('/api/auth/sign-in/social')
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      provider: 'google',
      callbackURL: '/mail/inbox',
      errorCallbackURL: '/sign-in',
    })
  })

  it.each([
    ['an error status', reply({ url: GOOGLE }, 429)],
    ['no URL', reply({})],
    ['a URL on another origin', reply({ url: 'https://evil.example.test/' })],
    ['a body that is not an object', reply('text')],
  ])('refuses %s', async (_name, fetchFn) => {
    await expect(googleSignInUrl(fetchFn)).rejects.toThrow(SignInStartError)
  })
})

describe('signInWithGoogle', () => {
  it('goes to the Google URL', async () => {
    const go = vi.fn()
    await signInWithGoogle(reply({ url: GOOGLE }), go)
    expect(go).toHaveBeenCalledWith(GOOGLE)
  })
})

describe('fetchConvexToken', () => {
  it('reads the token', async () => {
    expect(await fetchConvexToken(reply({ token: 'jwt' }))).toBe('jwt')
  })

  it('returns null when signed out or offline', async () => {
    expect(await fetchConvexToken(reply({}, 401))).toBeNull()
    expect(await fetchConvexToken(reply({ token: 1 }))).toBeNull()
    expect(await fetchConvexToken(() => Promise.reject(new Error('offline')))).toBeNull()
  })
})

describe('signOut', () => {
  it('posts the sign-out to the same origin and then goes to the sign-in page', async () => {
    const fetchFn = vi.fn(reply({ success: true }))
    const go = vi.fn()
    await signOut(fetchFn, go)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe('/api/auth/sign-out')
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(go).toHaveBeenCalledExactlyOnceWith('/sign-in')
  })

  it('stays on the page when the server refuses', async () => {
    const go = vi.fn()
    await expect(signOut(reply({}, 403), go)).rejects.toThrow(SignOutError)
    expect(go).not.toHaveBeenCalled()
  })

  it('stays on the page when the request fails', async () => {
    const go = vi.fn()
    await expect(signOut(() => Promise.reject(new Error('network')), go)).rejects.toThrow()
    expect(go).not.toHaveBeenCalled()
  })
})

describe('fakeSignIn', () => {
  it('posts to the fake login route and opens the inbox', async () => {
    const fetchFn = vi.fn(reply({ ok: true }))
    const go = vi.fn()
    await fakeSignIn(fetchFn, go)
    expect(fetchFn.mock.calls[0]?.[0]).toBe(FAKE_LOGIN_URL)
    expect(fetchFn.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(go).toHaveBeenCalledWith('/mail/inbox')
  })

  it('refuses when the route is absent', async () => {
    const go = vi.fn()
    await expect(fakeSignIn(reply({}, 404), go)).rejects.toThrow(SignInStartError)
    expect(go).not.toHaveBeenCalled()
  })
})

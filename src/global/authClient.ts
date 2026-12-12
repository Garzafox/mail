export const SIGN_IN_PATH = '/sign-in'
export const HOME_PATH = '/mail/inbox'
export const GOOGLE_AUTH_ORIGIN = 'https://accounts.google.com'

const SIGN_IN_URL = '/api/auth/sign-in/social'
const TOKEN_URL = '/api/auth/convex/token'
const SIGN_OUT_URL = '/api/auth/sign-out'
export const FAKE_LOGIN_URL = '/api/auth/fake-login'

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export class SignInStartError extends Error {
  constructor() {
    super('SIGN_IN_START_FAILED')
    this.name = 'SignInStartError'
  }
}

function stringField(body: unknown, key: string): string | null {
  if (typeof body !== 'object' || body === null || !(key in body)) return null
  const value: unknown = Object.getOwnPropertyDescriptor(body, key)?.value
  return typeof value === 'string' ? value : null
}

export async function googleSignInUrl(fetchFn: Fetch = fetch): Promise<string> {
  const response = await fetchFn(SIGN_IN_URL, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      provider: 'google',
      callbackURL: HOME_PATH,
      errorCallbackURL: SIGN_IN_PATH,
    }),
  })
  if (!response.ok) throw new SignInStartError()
  const url = stringField(await response.json(), 'url')
  if (url === null || new URL(url).origin !== GOOGLE_AUTH_ORIGIN) throw new SignInStartError()
  return url
}

export class SignOutError extends Error {
  constructor() {
    super('SIGN_OUT_FAILED')
    this.name = 'SignOutError'
  }
}

export async function signOut(
  fetchFn: Fetch = fetch,
  go: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): Promise<void> {
  const response = await fetchFn(SIGN_OUT_URL, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  if (!response.ok) throw new SignOutError()
  go(SIGN_IN_PATH)
}

export async function signInWithGoogle(
  fetchFn: Fetch = fetch,
  go: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): Promise<void> {
  go(await googleSignInUrl(fetchFn))
}

export async function fakeSignIn(
  fetchFn: Fetch = fetch,
  go: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): Promise<void> {
  const response = await fetchFn(FAKE_LOGIN_URL, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  if (!response.ok) throw new SignInStartError()
  go(HOME_PATH)
}

export async function fetchConvexToken(fetchFn: Fetch = fetch): Promise<string | null> {
  try {
    const response = await fetchFn(TOKEN_URL, { credentials: 'same-origin' })
    return response.ok ? stringField(await response.json(), 'token') : null
  } catch {
    return null
  }
}

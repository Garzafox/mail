export const SIGN_IN_PATH = '/sign-in'
export const GOOGLE_AUTH_ORIGIN = 'https://accounts.google.com'

const SIGN_IN_URL = '/api/auth/sign-in/social'
const TOKEN_URL = '/api/auth/convex/token'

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
    body: JSON.stringify({ provider: 'google', callbackURL: '/', errorCallbackURL: SIGN_IN_PATH }),
  })
  if (!response.ok) throw new SignInStartError()
  const url = stringField(await response.json(), 'url')
  if (url === null || new URL(url).origin !== GOOGLE_AUTH_ORIGIN) throw new SignInStartError()
  return url
}

export async function signInWithGoogle(
  fetchFn: Fetch = fetch,
  go: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): Promise<void> {
  go(await googleSignInUrl(fetchFn))
}

export async function fetchConvexToken(fetchFn: Fetch = fetch): Promise<string | null> {
  try {
    const response = await fetchFn(TOKEN_URL, { credentials: 'same-origin' })
    return response.ok ? stringField(await response.json(), 'token') : null
  } catch {
    return null
  }
}

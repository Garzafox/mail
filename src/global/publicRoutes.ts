export const AUTHED_LAYOUT = '/_authed'

export const PUBLIC_ROUTES: readonly string[] = ['/sign-in', '/spike', '/api/auth/$']

export const PUBLIC_SERVER_FUNCTIONS: readonly string[] = ['getAuthToken']

export const PUBLIC_SERVER_ROUTES: readonly string[] = ['server/routes/healthz.ts']

export const AUTH_MIDDLEWARE = 'authMiddleware'

export const PUBLIC_FUNCTIONS: readonly string[] = ['hello:greeting']

export const PUBLIC_HTTP_ROUTES: readonly string[] = [
  '/.well-known/openid-configuration',
  '/api/auth/*',
  '/resend/webhook',
]

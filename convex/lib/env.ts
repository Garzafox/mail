import { z } from 'zod'
import { type Email, emailOf } from './brand'
import { flagEnvNames } from './flags'

export const CONVEX_SECRET_NAMES = [
  'ALLOWED_EMAIL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'BETTER_AUTH_SECRET',
  'RESEND_API_KEY',
  'RESEND_WEBHOOK_SECRET',
] as const

export const CONVEX_ENV_NAMES = [
  'APP_ENV',
  'SITE_URL',
  'MAIL_FROM',
  'E2E_FAKE_LOGIN',
  ...CONVEX_SECRET_NAMES,
] as const

export const PRODUCTION_ORIGIN = 'https://mail.gggfox.com'

export type ConvexEnvName = (typeof CONVEX_ENV_NAMES)[number]

const APP_ENVS = ['development', 'local', 'ci', 'test', 'staging', 'production'] as const

const FLAG_KEY = /^FLAG_(KILL|SET)_[A-Z0-9_]+$/

const secret = z.string().min(1).optional()

const optionalEmail = z
  .string()
  .optional()
  .transform((value, ctx): Email | undefined => {
    if (value === undefined) return undefined
    const email = emailOf(value)
    if (email === null) ctx.addIssue({ code: 'custom', message: 'must be an email' })
    return email ?? undefined
  })

const schema = z.object({
  APP_ENV: z.enum(APP_ENVS).optional(),
  SITE_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .transform((value) => (value === undefined ? PRODUCTION_ORIGIN : new URL(value).origin)),
  ALLOWED_EMAIL: optionalEmail,
  MAIL_FROM: optionalEmail,
  E2E_FAKE_LOGIN: z.literal('1').optional(),
  GOOGLE_CLIENT_ID: secret,
  GOOGLE_CLIENT_SECRET: secret,
  BETTER_AUTH_SECRET: secret,
  RESEND_API_KEY: secret,
  RESEND_WEBHOOK_SECRET: secret,
})

type SecretName = Exclude<(typeof CONVEX_SECRET_NAMES)[number], 'ALLOWED_EMAIL'>

type Source = Readonly<Record<string, string | undefined>>

export type ConvexEnv = Readonly<{
  appEnv: (typeof APP_ENVS)[number] | undefined
  siteUrl: string
  allowedEmail: Email | undefined
  mailFrom: Email | undefined
  fakeLogin: boolean
  secrets: Readonly<Partial<Record<SecretName, string>>>
  flags: Readonly<Record<string, string | undefined>>
}>

export class ConvexEnvError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(['Invalid Convex environment:', ...issues.map((issue) => `- ${issue}`)].join('\n'))
    this.name = 'ConvexEnvError'
    this.issues = issues
  }
}

export function parseConvexEnv(source: Source): ConvexEnv {
  const present = Object.entries(source).filter(([, value]) => value !== '')
  const parsed = schema.safeParse(Object.fromEntries(present))
  if (!parsed.success) {
    throw new ConvexEnvError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }
  const flags: Record<string, string | undefined> = {}
  for (const [key, value] of present) {
    if (FLAG_KEY.test(key)) flags[key] = value
  }
  const { APP_ENV, SITE_URL, ALLOWED_EMAIL, MAIL_FROM, E2E_FAKE_LOGIN, ...secrets } = parsed.data
  const setSecrets: Partial<Record<SecretName, string>> = Object.fromEntries(
    Object.entries(secrets).filter(([, value]) => value !== undefined),
  )
  return Object.freeze({
    appEnv: APP_ENV,
    siteUrl: SITE_URL,
    allowedEmail: ALLOWED_EMAIL,
    mailFrom: MAIL_FROM,
    fakeLogin: E2E_FAKE_LOGIN === '1',
    secrets: Object.freeze(setSecrets),
    flags: Object.freeze(flags),
  })
}

export function rawConvexEnv(): Source {
  const names: readonly string[] = [...CONVEX_ENV_NAMES, ...flagEnvNames()]
  return Object.freeze(Object.fromEntries(names.map((name) => [name, process.env[name]])))
}

export function convexEnv(): ConvexEnv {
  return parseConvexEnv(rawConvexEnv())
}

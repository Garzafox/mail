import { z } from 'zod'

const APP_ENVS = ['development', 'local', 'ci', 'test', 'staging', 'production'] as const

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ENV: z.enum(APP_ENVS).default('development'),
  SOURCE_COMMIT: z.string().min(1).optional(),
  VITE_CONVEX_URL: z.url().optional(),
})

export type ServerConfig = Readonly<{
  port: number
  appEnv: (typeof APP_ENVS)[number]
  sourceCommit: string | undefined
  convexUrl: string | undefined
}>

export class EnvConfigError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(['Invalid server environment:', ...issues.map((issue) => `- ${issue}`)].join('\n'))
    this.name = 'EnvConfigError'
    this.issues = issues
  }
}

function withoutEmpty(source: Readonly<Record<string, string | undefined>>) {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''))
}

export function parseServerConfig(source: Readonly<Record<string, string | undefined>>) {
  const parsed = schema.safeParse(withoutEmpty(source))
  if (!parsed.success) {
    throw new EnvConfigError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }
  const env = parsed.data
  return Object.freeze<ServerConfig>({
    port: env.PORT,
    appEnv: env.APP_ENV,
    sourceCommit: env.SOURCE_COMMIT,
    convexUrl: env.VITE_CONVEX_URL,
  })
}

export function loadServerConfig(): ServerConfig {
  return parseServerConfig(process.env)
}

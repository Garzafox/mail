import { z } from 'zod'

const APP_ENVS = ['development', 'local', 'ci', 'test', 'staging', 'production'] as const

const schema = z.object({
  APP_ENV: z.enum(APP_ENVS).default('development'),
  SOURCE_COMMIT: z.string().min(1).optional(),
})

export type ServerConfig = Readonly<{
  appEnv: (typeof APP_ENVS)[number]
  sourceCommit: string | undefined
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
    appEnv: env.APP_ENV,
    sourceCommit: env.SOURCE_COMMIT,
  })
}

export function loadServerConfig(): ServerConfig {
  return parseServerConfig(process.env)
}

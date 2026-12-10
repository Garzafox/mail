import { z } from 'zod'
import { flagEnvNames } from './flags'

export const CONVEX_ENV_NAMES = ['APP_ENV'] as const

export type ConvexEnvName = (typeof CONVEX_ENV_NAMES)[number]

const APP_ENVS = ['development', 'local', 'ci', 'test', 'staging', 'production'] as const

const FLAG_KEY = /^FLAG_(KILL|SET)_[A-Z0-9_]+$/

const schema = z.object({
  APP_ENV: z.enum(APP_ENVS).optional(),
})

type Source = Readonly<Record<string, string | undefined>>

export type ConvexEnv = Readonly<{
  appEnv: (typeof APP_ENVS)[number] | undefined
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
  return Object.freeze({ appEnv: parsed.data.APP_ENV, flags: Object.freeze(flags) })
}

export function rawConvexEnv(): Source {
  const names: readonly string[] = [...CONVEX_ENV_NAMES, ...flagEnvNames()]
  return Object.freeze(Object.fromEntries(names.map((name) => [name, process.env[name]])))
}

export function convexEnv(): ConvexEnv {
  return parseConvexEnv(rawConvexEnv())
}

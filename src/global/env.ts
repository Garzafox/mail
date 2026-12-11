import { z } from './zod.ts'

const schema = z.object({
  VITE_CONVEX_URL: z.optional(z.url()),
  VITE_CONVEX_SITE_URL: z.optional(z.url({ protocol: /^https?$/ })),
  VITE_SITE_URL: z.optional(z.url({ protocol: /^https?$/ })),
  VITE_GIT_SHA: z.optional(z.string()),
})

export type ClientEnv = Readonly<{
  convexUrl: string | undefined
  convexSiteUrl: string | undefined
  siteOrigin: string | undefined
  gitSha: string | undefined
}>

export class ClientEnvError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(['Invalid client environment:', ...issues.map((issue) => `- ${issue}`)].join('\n'))
    this.name = 'ClientEnvError'
    this.issues = issues
  }
}

export function parseClientEnv(source: Readonly<Record<string, unknown>>): ClientEnv {
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''))
  const parsed = schema.safeParse(present)
  if (!parsed.success) {
    throw new ClientEnvError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }
  return Object.freeze({
    convexUrl: parsed.data.VITE_CONVEX_URL,
    convexSiteUrl: parsed.data.VITE_CONVEX_SITE_URL,
    siteOrigin:
      parsed.data.VITE_SITE_URL === undefined
        ? undefined
        : new URL(parsed.data.VITE_SITE_URL).origin,
    gitSha: parsed.data.VITE_GIT_SHA,
  })
}

export const clientEnv = parseClientEnv(import.meta.env)

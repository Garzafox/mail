import { z } from 'zod'
import { CONVEX_ENV_NAMES } from '../convex/lib/envNames.ts'

export type DeployEnvironment = 'staging' | 'production'

export type ConfigReport = Readonly<{
  ok: boolean
  missing: readonly string[]
  forbidden: readonly string[]
  lines: readonly string[]
}>

export const FORBIDDEN_NAMES: readonly string[] = ['E2E_FAKE_LOGIN']

export const REQUIRED_NAMES: readonly string[] = CONVEX_ENV_NAMES.filter(
  (name) => !FORBIDDEN_NAMES.includes(name),
)

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

export function parseEnvironment(value: string): DeployEnvironment {
  return z.enum(['staging', 'production']).parse(value)
}

export function parseNames(output: string): ReadonlySet<string> {
  return new Set(
    output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => NAME.test(line)),
  )
}

export function checkConvexConfig(
  environment: DeployEnvironment,
  names: ReadonlySet<string>,
): ConfigReport {
  const missing = REQUIRED_NAMES.filter((name) => !names.has(name))
  const forbidden = FORBIDDEN_NAMES.filter((name) => names.has(name))
  const ok = missing.length === 0 && forbidden.length === 0
  const lines = [
    ...missing.map(
      (name) =>
        `::error title=Convex config check::The ${environment} Convex deployment has no ${name}.`,
    ),
    ...forbidden.map(
      (name) =>
        `::error title=Convex config check::The ${environment} Convex deployment sets ${name}. Remove it.`,
    ),
    ok
      ? `Convex config check passed for ${environment}: ${REQUIRED_NAMES.length} names set.`
      : `Convex config check failed for ${environment}. Nothing was deployed. See docs/secrets.md.`,
  ]
  return { ok, missing, forbidden, lines }
}

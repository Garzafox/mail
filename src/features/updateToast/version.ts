import { z } from '../../global/zod.ts'

const healthSchema = z.object({ sha: z.string() })

const NO_BUILD_ID = 'unknown'

export const CHECK_INTERVAL_MS = 5 * 60 * 1000

export function normalizeSha(sha: string | null | undefined): string | null {
  return sha === null || sha === undefined || sha === '' || sha === NO_BUILD_ID ? null : sha
}

export function isNewVersion(own: string | null, live: string | null): boolean {
  return own !== null && live !== null && own !== live
}

export async function fetchLiveSha(
  fetchImpl: (input: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<string | null> {
  try {
    const response = await fetchImpl('/healthz', { cache: 'no-store' })
    if (!response.ok) return null
    const health = healthSchema.safeParse(await response.json())
    return health.success ? normalizeSha(health.data.sha) : null
  } catch {
    return null
  }
}

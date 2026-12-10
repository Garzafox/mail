export const FALLBACK_GREETING = 'Hello from Convex'

export function pickGreeting(input: { stored: string | undefined; readFromDb: boolean }): string {
  if (!input.readFromDb) return FALLBACK_GREETING
  const trimmed = input.stored?.trim()
  if (trimmed === undefined || trimmed === '') return FALLBACK_GREETING
  return trimmed
}

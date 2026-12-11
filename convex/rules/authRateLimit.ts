export type RateWindow = Readonly<{ count: number; windowStart: number }>

export type RateRule = Readonly<{ window: number; max: number }>

export type RateDecision =
  Readonly<{ allowed: true; next: RateWindow }> | Readonly<{ allowed: false; retryAfter: number }>

const MS_PER_SECOND = 1000

export function bucketOf(key: string): string {
  const separator = key.indexOf('|')
  return separator === -1 ? key : key.slice(separator + 1)
}

export function consumeWindow(row: RateWindow | null, rule: RateRule, now: number): RateDecision {
  const windowMs = rule.window * MS_PER_SECOND
  if (row === null || now - row.windowStart >= windowMs) {
    return { allowed: true, next: { count: 1, windowStart: now } }
  }
  if (row.count >= rule.max) {
    const retryAfter = Math.max(1, Math.ceil((row.windowStart + windowMs - now) / MS_PER_SECOND))
    return { allowed: false, retryAfter }
  }
  return { allowed: true, next: { count: row.count + 1, windowStart: row.windowStart } }
}

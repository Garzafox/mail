export function clientNowMs(): number {
  return Math.round(performance.timeOrigin + performance.now())
}

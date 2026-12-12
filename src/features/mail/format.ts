const KB = 1024
const MB = KB * KB

export function localZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

function dayKey(ms: number, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: zone,
  }).format(ms)
}

export function formatWhen(ms: number, now: number, zone: string): string {
  const sameDay = dayKey(ms, zone) === dayKey(now, zone)
  const sameYear = dayKey(ms, zone).slice(0, 4) === dayKey(now, zone).slice(0, 4)
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: 'numeric', minute: '2-digit', timeZone: zone }
    : sameYear
      ? { month: 'short', day: 'numeric', timeZone: zone }
      : { year: 'numeric', month: 'short', day: 'numeric', timeZone: zone }
  return new Intl.DateTimeFormat('en', options).format(ms)
}

const NARROW_SPACES = /[\u202f\u00a0]/g

export function formatFullDate(ms: number, zone: string): string {
  const day = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: zone,
  }).format(ms)
  const time = new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone,
  }).format(ms)
  return `${day}, ${time}`.replace(NARROW_SPACES, ' ')
}

export function formatBytes(size: number): string {
  if (size < KB) return `${String(size)} B`
  if (size < MB) return `${String(Math.round(size / KB))} KB`
  return `${(size / MB).toFixed(1)} MB`
}

export function senderLabel(item: {
  direction: 'inbound' | 'outbound'
  from: string
  fromName: string | undefined
  to: readonly string[]
}): string {
  if (item.direction === 'outbound') {
    const [first, ...rest] = item.to
    if (first === undefined) return 'No recipient'
    return rest.length === 0 ? `To ${first}` : `To ${first} and ${String(rest.length)} more`
  }
  return item.fromName ?? item.from
}

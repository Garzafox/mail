import { nowMs } from './time'

export type EventKind = 'query' | 'mutation' | 'action' | 'http' | 'job'
export type Outcome = 'success' | 'client_error' | 'error'

export type WideEvent = {
  wide_event: 1
  kind: EventKind
  name: string
  outcome: Outcome
  duration_ms: number
  fields: Record<string, unknown>
  error?: { type: string; message: string }
}

export const SCRUBBED = '[scrubbed]'

const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|email|phone|name|address|curp|rfc/i
const MESSAGE_LIMIT = 500

export function scrub(value: unknown, key = ''): unknown {
  if (SENSITIVE_KEY.test(key)) return SCRUBBED
  if (typeof value === 'string') return value.includes('@') ? SCRUBBED : value
  if (Array.isArray(value)) return value.map((item) => scrub(item, key))
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v, k)]))
  }
  return value
}

export function scrubFields(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, scrub(value, key)]))
}

export type EventBuilder = {
  add: (fields: Record<string, unknown>) => void
}

export type Sink = (line: string) => void

export type WideEventContext = {
  kind: EventKind
  name: string
  sink?: Sink
  now?: () => number
}

function describeError(error: unknown): { type: string; message: string } {
  if (error instanceof Error) {
    return { type: error.name, message: error.message.slice(0, MESSAGE_LIMIT) }
  }
  return { type: 'unknown', message: String(error).slice(0, MESSAGE_LIMIT) }
}

export async function withWideEvent<T>(
  context: WideEventContext,
  work: (event: EventBuilder) => Promise<T>,
): Promise<T> {
  const now = context.now ?? nowMs
  const sink: Sink =
    context.sink ??
    ((line) => {
      console.log(line)
    })
  const fields: Record<string, unknown> = {}
  const started = now()
  const emit = (outcome: Outcome, error?: unknown) => {
    const event: WideEvent = {
      wide_event: 1,
      kind: context.kind,
      name: context.name,
      outcome,
      duration_ms: now() - started,
      fields: scrubFields(fields),
      ...(error === undefined ? {} : { error: describeError(error) }),
    }
    sink(JSON.stringify(event))
  }
  try {
    const result = await work({ add: (more) => Object.assign(fields, more) })
    emit('success')
    return result
  } catch (error) {
    emit('error', error)
    throw error
  }
}

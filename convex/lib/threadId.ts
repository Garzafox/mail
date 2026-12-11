import type { ThreadId } from './brand'

const THREAD_ID_MAX = 998
const NO_SPACE_OR_ANGLE = /^[^\s<>]+$/

function isThreadId(key: string): key is ThreadId {
  return key.length > 0 && key.length <= THREAD_ID_MAX && NO_SPACE_OR_ANGLE.test(key)
}

export function threadIdOf(value: unknown): ThreadId | null {
  if (typeof value !== 'string') return null
  const key = value.trim().replace(/^<|>$/g, '')
  return isThreadId(key) ? key : null
}

import {
  emailOf,
  messageIdOf,
  svixIdOf,
  threadIdOf,
  type Email,
  type MessageId,
  type SvixId,
  type ThreadId,
} from './lib/brand'

function must<T>(value: T | null): T {
  if (value === null) throw new Error('Invalid mail fixture')
  return value
}

export const OWNER: Email = must(emailOf('owner@example.test'))
export const SENDER: Email = must(emailOf('sender@example.test'))

export function msgId(text: string): MessageId {
  return must(messageIdOf(`${text}@example.test`))
}

export function threadKey(text: string): ThreadId {
  return must(threadIdOf(`${text}@example.test`))
}

export function svix(text: string): SvixId {
  return must(svixIdOf(text))
}

export function inbound(text: string, extra: Record<string, unknown> = {}) {
  return {
    messageId: msgId(text),
    direction: 'inbound' as const,
    references: [],
    from: SENDER,
    to: [OWNER],
    cc: [],
    bcc: [],
    subject: `Subject ${text}`,
    bodyText: `Body ${text}`,
    sortAt: 1000,
    attachments: [],
    ...extra,
  }
}

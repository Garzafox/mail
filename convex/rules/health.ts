import { MAIL_LIMITS } from '../lib/mailLimits'
import { DAY_MS } from '../lib/time'
import { utcDayStart } from './sendQuota'

export type WebhookRow = Readonly<{
  eventType: string
  receivedAt: number
  status: 'received' | 'processed' | 'failed'
}>

export type SentRow = Readonly<{ sortAt: number; deliveryStatus?: string }>

export type DayRow = Readonly<{ count: number; windowStart: number }>

export type HealthInput = Readonly<{
  now: number
  webhooks: readonly WebhookRow[]
  sent: readonly SentRow[]
  day: DayRow | null
  ingestOn: boolean
  sendOn: boolean
}>

export type MailHealth = Readonly<{
  ingestOn: boolean
  sendOn: boolean
  lastReceivedAt: number | null
  lastSentAt: number | null
  failedWebhooks24h: number
  failedWebhooksCapped: boolean
  badSends: number
  sentToday: number
  sendsPerDay: number
}>

const BAD_DELIVERY: readonly string[] = ['bounced', 'complained', 'failed']

export function summarizeHealth(input: HealthInput): MailHealth {
  const since = input.now - DAY_MS
  const received = input.webhooks.find(
    (row) => row.eventType === 'email.received' && row.status === 'processed',
  )
  const sentToday =
    input.day !== null && input.day.windowStart === utcDayStart(input.now) ? input.day.count : 0
  return {
    ingestOn: input.ingestOn,
    sendOn: input.sendOn,
    lastReceivedAt: received?.receivedAt ?? null,
    lastSentAt: input.sent[0]?.sortAt ?? null,
    failedWebhooks24h: input.webhooks.filter(
      (row) => row.status === 'failed' && row.receivedAt >= since,
    ).length,
    failedWebhooksCapped: input.webhooks.length >= MAIL_LIMITS.healthWebhookRows,
    badSends: input.sent.filter(
      (row) => row.deliveryStatus !== undefined && BAD_DELIVERY.includes(row.deliveryStatus),
    ).length,
    sentToday,
    sendsPerDay: MAIL_LIMITS.sendsPerDay,
  }
}

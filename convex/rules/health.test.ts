import { describe, expect, it } from 'vitest'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { DAY_MS } from '../lib/time'
import { summarizeHealth, type HealthInput } from './health'

const NOW = 20_000 * DAY_MS + DAY_MS / 2

const base: HealthInput = {
  now: NOW,
  webhooks: [],
  sent: [],
  day: null,
  ingestOn: true,
  sendOn: true,
}

describe('summarizeHealth', () => {
  it('reports an empty mailbox', () => {
    expect(summarizeHealth(base)).toEqual({
      ingestOn: true,
      sendOn: true,
      lastReceivedAt: null,
      lastSentAt: null,
      failedWebhooks24h: 0,
      failedWebhooksCapped: false,
      badSends: 0,
      sentToday: 0,
      sendsPerDay: MAIL_LIMITS.sendsPerDay,
    })
  })

  it('finds the last processed received mail, newest row first', () => {
    const result = summarizeHealth({
      ...base,
      webhooks: [
        { eventType: 'email.delivered', receivedAt: NOW - 1, status: 'processed' },
        { eventType: 'email.received', receivedAt: NOW - 2, status: 'failed' },
        { eventType: 'email.received', receivedAt: NOW - 3, status: 'processed' },
        { eventType: 'email.received', receivedAt: NOW - 9, status: 'processed' },
      ],
    })
    expect(result.lastReceivedAt).toBe(NOW - 3)
  })

  it('counts only failed webhooks of the last 24 hours', () => {
    const result = summarizeHealth({
      ...base,
      webhooks: [
        { eventType: 'email.received', receivedAt: NOW - 10, status: 'failed' },
        { eventType: 'email.bounced', receivedAt: NOW - DAY_MS + 1, status: 'failed' },
        { eventType: 'email.received', receivedAt: NOW - DAY_MS - 1, status: 'failed' },
        { eventType: 'email.received', receivedAt: NOW - 5, status: 'processed' },
      ],
    })
    expect(result.failedWebhooks24h).toBe(2)
  })

  it('marks the count as capped when the read hits its limit', () => {
    const webhooks = Array.from({ length: MAIL_LIMITS.healthWebhookRows }, () => ({
      eventType: 'email.received',
      receivedAt: NOW,
      status: 'failed' as const,
    }))
    const result = summarizeHealth({ ...base, webhooks })
    expect(result.failedWebhooksCapped).toBe(true)
    expect(result.failedWebhooks24h).toBe(MAIL_LIMITS.healthWebhookRows)
  })

  it('counts bad sends and reads the last send time', () => {
    const result = summarizeHealth({
      ...base,
      sent: [
        { sortAt: 9, deliveryStatus: 'delivered' },
        { sortAt: 8, deliveryStatus: 'bounced' },
        { sortAt: 7, deliveryStatus: 'failed' },
        { sortAt: 6, deliveryStatus: 'complained' },
        { sortAt: 5 },
      ],
    })
    expect(result.lastSentAt).toBe(9)
    expect(result.badSends).toBe(3)
  })

  it('counts today sends only inside the current UTC day', () => {
    const today = { count: 7, windowStart: 20_000 * DAY_MS }
    expect(summarizeHealth({ ...base, day: today }).sentToday).toBe(7)
    expect(
      summarizeHealth({ ...base, day: { ...today, windowStart: 19_999 * DAY_MS } }).sentToday,
    ).toBe(0)
  })
})

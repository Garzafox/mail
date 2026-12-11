import { describe, expect, it } from 'vitest'
import { DELIVERY_EVENT_TYPES, deliveryStatusOfEvent, nextDeliveryStatus } from './delivery'

describe('deliveryStatusOfEvent', () => {
  it.each([
    ['email.sent', 'sent'],
    ['email.delivered', 'delivered'],
    ['email.bounced', 'bounced'],
    ['email.complained', 'complained'],
    ['email.failed', 'failed'],
  ])('maps %s to %s', (type, status) => {
    expect(deliveryStatusOfEvent(type)).toBe(status)
  })

  it.each(['email.received', 'email.delivery_delayed', 'toString', '__proto__'])(
    'ignores %s',
    (type) => {
      expect(deliveryStatusOfEvent(type)).toBeNull()
    },
  )

  it('lists the five delivery event types', () => {
    expect(DELIVERY_EVENT_TYPES).toHaveLength(5)
  })
})

describe('nextDeliveryStatus', () => {
  it('moves forward', () => {
    expect(nextDeliveryStatus(undefined, 'sent')).toBe('sent')
    expect(nextDeliveryStatus('queued', 'sent')).toBe('sent')
    expect(nextDeliveryStatus('sent', 'delivered')).toBe('delivered')
    expect(nextDeliveryStatus('delivered', 'complained')).toBe('complained')
    expect(nextDeliveryStatus('sent', 'bounced')).toBe('bounced')
  })

  it('never moves back when events arrive out of order', () => {
    expect(nextDeliveryStatus('delivered', 'sent')).toBe('delivered')
    expect(nextDeliveryStatus('bounced', 'delivered')).toBe('bounced')
    expect(nextDeliveryStatus('failed', 'sent')).toBe('failed')
    expect(nextDeliveryStatus('bounced', 'failed')).toBe('bounced')
  })
})

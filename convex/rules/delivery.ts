import type { Infer } from 'convex/values'
import type { vDeliveryStatus } from '../schema'

export type DeliveryStatus = Infer<typeof vDeliveryStatus>

const EVENT_STATUS: ReadonlyMap<string, DeliveryStatus> = new Map([
  ['email.sent', 'sent'],
  ['email.delivered', 'delivered'],
  ['email.bounced', 'bounced'],
  ['email.complained', 'complained'],
  ['email.failed', 'failed'],
])

const RANK: Readonly<Record<DeliveryStatus, number>> = {
  queued: 0,
  sent: 1,
  delivered: 2,
  bounced: 3,
  complained: 3,
  failed: 3,
}

export const MESSAGE_TAG = 'message'

export const DELIVERY_EVENT_TYPES: readonly string[] = [...EVENT_STATUS.keys()]

export function deliveryStatusOfEvent(eventType: string): DeliveryStatus | null {
  return EVENT_STATUS.get(eventType) ?? null
}

export function nextDeliveryStatus(
  current: DeliveryStatus | undefined,
  incoming: DeliveryStatus,
): DeliveryStatus {
  if (current === undefined) return incoming
  return RANK[incoming] > RANK[current] ? incoming : current
}

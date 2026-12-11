import { cssClass } from './cssClass.ts'
import styles from './DeliveryBadge.module.css'

export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed'

export const STATUS_TEXT: Readonly<Record<DeliveryStatus, string>> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Not sent',
}

const TONE: Readonly<Record<DeliveryStatus, 'pending' | 'good' | 'bad'>> = {
  queued: 'pending',
  sent: 'pending',
  delivered: 'good',
  bounced: 'bad',
  complained: 'bad',
  failed: 'bad',
}

export function DeliveryBadge({ status }: Readonly<{ status: DeliveryStatus }>) {
  return (
    <span className={cssClass(styles, 'badge')} data-tone={TONE[status]}>
      {STATUS_TEXT[status]}
    </span>
  )
}

export function LoadingBadge() {
  return <span className={cssClass(styles, 'badge')}>Loading</span>
}

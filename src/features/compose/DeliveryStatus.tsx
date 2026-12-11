import type { ReactNode } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './Compose.module.css'
import { STATUS_TEXT, type DeliveryView } from './composeModel.ts'

const c = (name: string) => cssClass(styles, name)

const TONE: Readonly<Record<DeliveryView['deliveryStatus'], 'pending' | 'good' | 'bad'>> = {
  queued: 'pending',
  sent: 'pending',
  delivered: 'good',
  bounced: 'bad',
  complained: 'bad',
  failed: 'bad',
}

export function DeliveryBadge({ status }: Readonly<{ status: DeliveryView['deliveryStatus'] }>) {
  return (
    <span className={c('badge')} data-tone={TONE[status]}>
      {STATUS_TEXT[status]}
    </span>
  )
}

type Props = Readonly<{ view: DeliveryView | undefined; actions: ReactNode }>

export function SentPanel({ view, actions }: Props) {
  const reason = view?.deliveryError ?? null
  return (
    <section className={c('sent')} aria-labelledby="sent-title">
      <h1 id="sent-title" className={c('heading')}>
        Message status
      </h1>
      <p className={c('sentLine')} role="status">
        <span>Delivery status:</span>
        {view === undefined ? (
          <span className={c('badge')}>Loading</span>
        ) : (
          <DeliveryBadge status={view.deliveryStatus} />
        )}
      </p>
      {reason !== null && <p className={c('muted')}>Reason code: {reason}</p>}
      <p className={c('muted')}>The status changes when Resend reports delivery.</p>
      <div className={c('actions')}>{actions}</div>
    </section>
  )
}

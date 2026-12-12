import { cssClass } from '../../global/cssClass.ts'
import { formatWhen, localZone } from './format.ts'
import styles from './HealthLine.module.css'
import { useMailSource } from './MailSourceContext.tsx'
import type { MailHealth } from './types.ts'

const c = (name: string) => cssClass(styles, name)

export function lastText(at: number | null, now: number, zone: string): string {
  return at === null ? 'none yet' : formatWhen(at, now, zone)
}

export function failedText(health: MailHealth): string {
  const count = `${String(health.failedWebhooks24h)}${health.failedWebhooksCapped ? '+' : ''}`
  return `${count} failed in 24 h`
}

export function badSendText(count: number): string {
  if (count === 0) return 'none'
  return count === 1 ? '1 not delivered' : `${String(count)} not delivered`
}

type Props = Readonly<{ health: MailHealth; now: number; zone: string }>

export function HealthSummary({ health, now, zone }: Props) {
  const webhookBad = health.failedWebhooks24h > 0
  const sendBad = health.badSends > 0
  return (
    <section className={c('health')} aria-label="Send and receive health">
      {health.ingestOn ? null : (
        <p role="alert" className={c('notice')}>
          Receiving is off. The app does not store new mail.
        </p>
      )}
      {health.sendOn ? null : (
        <p role="alert" className={c('notice')}>
          Sending is off. The app sends no mail.
        </p>
      )}
      <dl className={c('list')}>
        <div className={c('item')}>
          <dt>Last received</dt>
          <dd>{lastText(health.lastReceivedAt, now, zone)}</dd>
        </div>
        <div className={c('item')}>
          <dt>Last sent</dt>
          <dd>{lastText(health.lastSentAt, now, zone)}</dd>
        </div>
        <div className={c('item')} data-bad={webhookBad ? '' : undefined}>
          <dt>Webhook events</dt>
          <dd>{failedText(health)}</dd>
        </div>
        <div className={c('item')} data-bad={sendBad ? '' : undefined}>
          <dt>Recent sends</dt>
          <dd>{badSendText(health.badSends)}</dd>
        </div>
      </dl>
    </section>
  )
}

export function HealthLine({ now }: Readonly<{ now: number }>) {
  const state = useMailSource().useHealth()
  if (state.status === 'loading') return null
  return <HealthSummary health={state.health} now={now} zone={localZone()} />
}

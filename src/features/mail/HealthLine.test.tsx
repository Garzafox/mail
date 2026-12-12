import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { badSendText, failedText, HealthSummary } from './HealthLine.tsx'
import type { MailHealth } from './types.ts'

afterEach(cleanup)

const NOW = 1796990400000

const GOOD: MailHealth = {
  ingestOn: true,
  sendOn: true,
  lastReceivedAt: NOW - 60_000,
  lastSentAt: null,
  failedWebhooks24h: 0,
  failedWebhooksCapped: false,
  badSends: 0,
  sentToday: 0,
  sendsPerDay: 100,
}

function show(health: MailHealth) {
  render(<HealthSummary health={health} now={NOW} zone="UTC" />)
}

describe('HealthSummary', () => {
  it('shows a healthy state without a notice', () => {
    show(GOOD)
    expect(screen.getByText('Last received').nextSibling).toHaveTextContent('11:59 AM')
    expect(screen.getByText('Last sent').nextSibling).toHaveTextContent('none yet')
    expect(screen.getByText('Webhook events').nextSibling).toHaveTextContent('0 failed in 24 h')
    expect(screen.getByText('Recent sends').nextSibling).toHaveTextContent('none')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('warns when receiving is off', () => {
    show({ ...GOOD, ingestOn: false })
    expect(screen.getByRole('alert')).toHaveTextContent('Receiving is off')
  })

  it('warns when sending is off', () => {
    show({ ...GOOD, sendOn: false })
    expect(screen.getByRole('alert')).toHaveTextContent('Sending is off')
  })

  it('shows failures and bad sends', () => {
    show({ ...GOOD, failedWebhooks24h: 3, badSends: 2 })
    expect(screen.getByText('Webhook events').nextSibling).toHaveTextContent('3 failed in 24 h')
    expect(screen.getByText('Recent sends').nextSibling).toHaveTextContent('2 not delivered')
  })
})

describe('health texts', () => {
  it('marks a capped count and a single bad send', () => {
    expect(failedText({ ...GOOD, failedWebhooks24h: 200, failedWebhooksCapped: true })).toBe(
      '200+ failed in 24 h',
    )
    expect(badSendText(1)).toBe('1 not delivered')
  })
})

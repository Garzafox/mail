import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DeliveryBadge } from '../../global/DeliveryBadge.tsx'
import { SentPanel } from './DeliveryStatus.tsx'

afterEach(cleanup)

describe('delivery status', () => {
  it.each([
    ['queued', 'Queued', 'pending'],
    ['delivered', 'Delivered', 'good'],
    ['bounced', 'Bounced', 'bad'],
  ] as const)('shows %s as %s', (status, text, tone) => {
    render(<DeliveryBadge status={status} />)
    expect(screen.getByText(text)).toHaveAttribute('data-tone', tone)
  })

  it('shows loading, then the status and the reason code', () => {
    const { rerender } = render(<SentPanel view={undefined} actions={null} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    rerender(
      <SentPanel view={{ deliveryStatus: 'failed', deliveryError: 'SEND_OFF' }} actions={null} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Not sent')
    expect(screen.getByText('Reason code: SEND_OFF')).toBeVisible()
  })
})

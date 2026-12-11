import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MailErrorBoundary } from './MailErrorBoundary.tsx'

let broken = true

function Probe() {
  if (broken) throw new Error('QUERY_FAILED')
  return <p>Loaded</p>
}

describe('MailErrorBoundary', () => {
  it('shows an error with a retry and recovers', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <MailErrorBoundary label="the message list">
        <Probe />
      </MailErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('could not load the message list')
    broken = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Loaded')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('shows its children when nothing fails', () => {
    function Ok() {
      const [n] = useState(1)
      return <p>Fine {String(n)}</p>
    }
    render(
      <MailErrorBoundary label="x">
        <Ok />
      </MailErrorBoundary>,
    )
    expect(screen.getByText('Fine 1')).toBeInTheDocument()
  })
})

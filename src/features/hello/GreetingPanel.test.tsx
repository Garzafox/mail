import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GreetingPanel } from './GreetingPanel.tsx'

describe('GreetingPanel', () => {
  it('shows the message when ready', () => {
    render(<GreetingPanel state={{ status: 'ready', message: 'Hello' }} />)
    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  it('announces loading', () => {
    render(<GreetingPanel state={{ status: 'loading' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('explains how to connect when offline', () => {
    render(<GreetingPanel state={{ status: 'offline' }} />)
    expect(screen.getByText(/VITE_CONVEX_URL/)).toBeInTheDocument()
  })
})

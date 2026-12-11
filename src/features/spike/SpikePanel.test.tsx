import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { SPIKE_MESSAGES, SpikePanel } from './index.ts'

describe('SpikePanel', () => {
  afterEach(cleanup)

  it('renders on the server with no inline style and no error', () => {
    const html = renderToString(<SpikePanel />)
    expect(html).toContain('role="listbox"')
    for (const message of SPIKE_MESSAGES) expect(html).toContain(message.subject)
    expect(html).not.toMatch(/\sstyle="/)
  })

  it('selects one message on click', () => {
    render(<SpikePanel />)
    const options = screen.getAllByRole('option')
    fireEvent.click(options[1] ?? document.body)
    const selected = screen
      .getAllByRole('option')
      .filter((option) => option.getAttribute('aria-selected') === 'true')
    expect(selected).toHaveLength(1)
  })

  it('opens the dialog and closes it with Escape', () => {
    render(<SpikePanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Write a message' }))
    const dialog = screen.getByRole('dialog', { name: 'New message' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

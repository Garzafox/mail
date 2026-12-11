import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { REFUSAL_MESSAGE, SignInPanel, START_FAILED_MESSAGE } from './SignInPanel.tsx'

afterEach(cleanup)

describe('SignInPanel', () => {
  it('shows the sign-in button and no message', () => {
    render(<SignInPanel refused={false} onSignIn={() => Promise.resolve()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to Mail' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the generic refusal message and no address', () => {
    render(<SignInPanel refused onSignIn={() => Promise.resolve()} />)
    expect(screen.getByRole('alert')).toHaveTextContent(REFUSAL_MESSAGE)
    expect(document.body.textContent).not.toContain('@')
  })

  it('disables the button while Google opens', () => {
    const onSignIn = vi.fn(() => new Promise<void>(() => undefined))
    render(<SignInPanel refused={false} onSignIn={onSignIn} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onSignIn).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Opening Google' })).toBeDisabled()
  })

  it('shows a message when the sign-in cannot start', async () => {
    render(<SignInPanel refused onSignIn={() => Promise.reject(new Error('429'))} />)
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText(START_FAILED_MESSAGE)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled()
  })
})

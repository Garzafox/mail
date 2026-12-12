import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SIGN_OUT_FAILED_MESSAGE, SignOutButton } from './SignOutButton.tsx'

describe('SignOutButton', () => {
  it('has the name Sign out and calls the sign-out once', () => {
    const onSignOut = vi.fn(() => Promise.resolve())
    render(<SignOutButton onSignOut={onSignOut} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(onSignOut).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled()
  })

  it('is a native button in the tab order', () => {
    render(<SignOutButton onSignOut={() => Promise.resolve()} />)
    const button = screen.getByRole('button', { name: 'Sign out' })
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')
    expect(button).not.toHaveAttribute('tabindex')
  })

  it('shows an alert and enables the button again when the sign-out fails', async () => {
    render(<SignOutButton onSignOut={() => Promise.reject(new Error('no'))} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_OUT_FAILED_MESSAGE)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    })
  })
})

import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const startContext = vi.hoisted((): { nonce: string | undefined } => ({ nonce: undefined }))
const session = vi.hoisted((): { token: string | null } => ({ token: null }))

vi.mock('@tanstack/react-start', () => ({
  getGlobalStartContext: () => startContext,
}))

vi.mock('./global/session.ts', () => ({
  getAuthToken: () => Promise.resolve(session.token),
}))

const { createAppRouter, getRouter } = await import('./router.tsx')

function renderAt(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  session.token = null
})

describe('app router', () => {
  it('sends a signed-out visitor from the home route to the sign-in page', async () => {
    const router = renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to Mail' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/sign-in')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })

  it('sends a signed-in visitor from the home route to the inbox', async () => {
    session.token = 'test-token'
    const router = renderAt('/')
    expect(await screen.findByRole('listbox', { name: 'Inbox messages' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/mail/inbox')
    expect(screen.queryByText('Project template')).toBeNull()
  })

  it('sends a signed-in visitor from the sign-in page to the inbox', async () => {
    session.token = 'test-token'
    const router = renderAt('/sign-in')
    expect(await screen.findByRole('listbox', { name: 'Inbox messages' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/mail/inbox')
  })

  it('shows the generic refusal message after a refused sign-in', async () => {
    renderAt('/sign-in?error=access_denied')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign-in failed. This account cannot use this app.',
    )
    expect(screen.getByRole('alert').textContent).not.toContain('access_denied')
  })

  it('keeps the sample mail pages public', async () => {
    renderAt('/sample/mail/inbox')
    expect(await screen.findByRole('listbox', { name: 'Inbox messages' })).toBeVisible()
  })

  it('sends a signed-out visitor from the mail pages to the sign-in page', async () => {
    const router = renderAt('/mail/inbox')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to Mail' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  it('creates a router without a nonce', () => {
    expect(getRouter().options.ssr).toBeUndefined()
  })

  it('gives the nonce of the request to the router', () => {
    startContext.nonce = 'abc'
    expect(getRouter().options.ssr).toEqual({ nonce: 'abc' })
  })
})

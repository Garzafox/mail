import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const startContext = vi.hoisted((): { nonce: string | undefined } => ({ nonce: undefined }))

vi.mock('@tanstack/react-start', () => ({
  getGlobalStartContext: () => startContext,
}))

const { createAppRouter, getRouter } = await import('./router.tsx')

describe('app router', () => {
  it('renders the home route with a skip link', async () => {
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ['/'] }) })
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Project template' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByText(/VITE_CONVEX_URL/)).toBeInTheDocument()
  })

  it('creates a router without a nonce', () => {
    expect(getRouter().options.ssr).toBeUndefined()
  })

  it('gives the nonce of the request to the router', () => {
    startContext.nonce = 'abc'
    expect(getRouter().options.ssr).toEqual({ nonce: 'abc' })
  })
})

import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppProviders } from './global/AppProviders.tsx'
import { createAppRouter } from './router.ts'

describe('app router', () => {
  it('renders the home route with a skip link', async () => {
    const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }))
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Project template' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByText(/VITE_CONVEX_URL/)).toBeInTheDocument()
  })

  it('creates a router without a history', () => {
    expect(createAppRouter().state.location.pathname).toBeTypeOf('string')
  })
})

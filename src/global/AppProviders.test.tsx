import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

describe('AppProviders', () => {
  it('renders children without a Convex URL', async () => {
    vi.resetModules()
    const { AppProviders } = await import('./AppProviders.tsx')
    render(
      <AppProviders>
        <p>child</p>
      </AppProviders>,
    )
    expect(screen.getByText('child')).toBeInTheDocument()
  })

  it('renders children inside the provider with a Convex URL', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_CONVEX_URL', 'https://example.convex.cloud')
    const { AppProviders } = await import('./AppProviders.tsx')
    render(
      <AppProviders>
        <p>wrapped</p>
      </AppProviders>,
    )
    expect(screen.getByText('wrapped')).toBeInTheDocument()
    vi.unstubAllEnvs()
  })
})

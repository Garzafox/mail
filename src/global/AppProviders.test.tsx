import { render, screen } from '@testing-library/react'
import { renderHook } from '@testing-library/react'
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

  it('gives Convex the server token first, then a fresh token', async () => {
    vi.resetModules()
    const { makeUseAuth } = await import('./AppProviders.tsx')
    const fetchToken = vi.fn(() => Promise.resolve('fresh'))
    const { result } = renderHook(makeUseAuth('initial', fetchToken))
    expect(result.current.isAuthenticated).toBe(true)
    expect(await result.current.fetchAccessToken({ forceRefreshToken: false })).toBe('initial')
    expect(await result.current.fetchAccessToken({ forceRefreshToken: true })).toBe('fresh')
  })

  it('reports a signed-out visitor and asks the server for a token', async () => {
    vi.resetModules()
    const { makeUseAuth } = await import('./AppProviders.tsx')
    const fetchToken = vi.fn(() => Promise.resolve(null))
    const { result } = renderHook(makeUseAuth(null, fetchToken))
    expect(result.current.isAuthenticated).toBe(false)
    expect(await result.current.fetchAccessToken({ forceRefreshToken: false })).toBeNull()
    expect(fetchToken).toHaveBeenCalledOnce()
  })
})

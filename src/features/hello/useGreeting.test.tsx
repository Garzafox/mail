import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useQuery = vi.fn<(...args: unknown[]) => string | undefined>()

vi.mock('convex/react', () => ({ useQuery }))

describe('useGreeting', () => {
  beforeEach(() => {
    useQuery.mockReset()
  })

  it('is offline without a Convex URL', async () => {
    const { useGreeting, useOfflineGreeting } = await import('./useGreeting.ts')
    expect(renderHook(() => useOfflineGreeting()).result.current).toEqual({ status: 'offline' })
    expect(renderHook(() => useGreeting()).result.current).toEqual({ status: 'offline' })
  })

  it('reports loading while the query has no result', async () => {
    useQuery.mockReturnValue(undefined)
    const { useConnectedGreeting } = await import('./useGreeting.ts')
    expect(renderHook(() => useConnectedGreeting()).result.current).toEqual({ status: 'loading' })
  })

  it('reports the message when the query answers', async () => {
    useQuery.mockReturnValue('Hola')
    const { useConnectedGreeting } = await import('./useGreeting.ts')
    expect(renderHook(() => useConnectedGreeting()).result.current).toEqual({
      status: 'ready',
      message: 'Hola',
    })
  })
})

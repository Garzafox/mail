import { describe, expect, it } from 'vitest'
import { createConvexClient } from './convexClient.ts'

describe('createConvexClient', () => {
  it('returns nothing without a URL', () => {
    expect(createConvexClient(undefined)).toBeUndefined()
    expect(createConvexClient('')).toBeUndefined()
  })

  it('creates a client for a URL', async () => {
    const client = createConvexClient('https://example.convex.cloud')
    expect(client).toBeDefined()
    await client?.close()
  })
})

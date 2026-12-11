import { afterEach, describe, expect, it, vi } from 'vitest'

describe('jitless zod', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('parses an object with no call to the Function constructor', async () => {
    const probe = vi.fn()
    vi.resetModules()
    vi.stubGlobal('Function', probe)
    const { z } = await import('./zod.ts')
    const schema = z.object({ sha: z.string() })
    for (let run = 0; run < 3; run += 1)
      expect(schema.parse({ sha: 'abc' })).toEqual({ sha: 'abc' })
    expect(probe).not.toHaveBeenCalled()
  })
})

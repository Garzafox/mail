import { describe, expect, it, vi } from 'vitest'
import { fetchLiveSha, isNewVersion, normalizeSha } from './version.ts'

const OURS = '83bdff4d1d87dcd2d45f1bff98206f5e7956192e'
const LIVE = 'fc249d0fe8e4a3d38cc8d646258cec9c63fa1cf5'

describe('normalizeSha', () => {
  it('keeps a real commit', () => {
    expect(normalizeSha(OURS)).toBe(OURS)
  })

  it.each([undefined, null, '', 'unknown'])('gives null for %s', (value) => {
    expect(normalizeSha(value)).toBeNull()
  })
})

describe('isNewVersion', () => {
  it('is true when the server runs another commit', () => {
    expect(isNewVersion(OURS, LIVE)).toBe(true)
  })

  it('is false for the same commit', () => {
    expect(isNewVersion(OURS, OURS)).toBe(false)
  })

  it('is false when either side has no commit', () => {
    expect(isNewVersion(null, LIVE)).toBe(false)
    expect(isNewVersion(OURS, null)).toBe(false)
  })
})

describe('fetchLiveSha', () => {
  const answer = (body: unknown, init?: ResponseInit) =>
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), init)))

  it('reads the commit from /healthz and skips every cache', async () => {
    const fetchImpl = answer({ status: 'ok', sha: LIVE, env: 'prod' })
    expect(await fetchLiveSha(fetchImpl)).toBe(LIVE)
    expect(fetchImpl).toHaveBeenCalledWith('/healthz', { cache: 'no-store' })
  })

  it('gives null when the server has no build id', async () => {
    expect(await fetchLiveSha(answer({ sha: 'unknown' }))).toBeNull()
  })

  it('gives null for an error status, a network failure or a body that is not JSON', async () => {
    expect(await fetchLiveSha(answer({ sha: LIVE }, { status: 502 }))).toBeNull()
    expect(await fetchLiveSha(() => Promise.reject(new TypeError('offline')))).toBeNull()
    expect(await fetchLiveSha(() => Promise.resolve(new Response('<html>')))).toBeNull()
    expect(await fetchLiveSha(answer({ nope: 1 }))).toBeNull()
  })
})

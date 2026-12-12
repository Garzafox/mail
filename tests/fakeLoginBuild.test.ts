import { resolveConfig } from 'vite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeLoginGuard } from '../vite.config.ts'

const CONFIG = new URL('../vite.config.ts', import.meta.url).pathname
const LOCAL = {
  VITE_CONVEX_URL: 'http://127.0.0.1:3210',
  VITE_CONVEX_SITE_URL: 'http://127.0.0.1:3211',
  VITE_SITE_URL: 'http://localhost:4173',
}

function stub(values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value)
}

const build = () => resolveConfig({ configFile: CONFIG, mode: 'production' }, 'build')
const guardOnly = () =>
  resolveConfig({ configFile: false, plugins: [fakeLoginGuard()], mode: 'production' }, 'build')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the fake login build guard', () => {
  it('stops a build that points the fake login at a deployed Convex', async () => {
    stub({
      VITE_FAKE_LOGIN: '1',
      VITE_CONVEX_URL: 'https://example-123.convex.cloud',
      VITE_CONVEX_SITE_URL: 'https://example-123.convex.site',
    })
    await expect(build()).rejects.toThrow(/VITE_FAKE_LOGIN: needs VITE_CONVEX_URL/)
  })

  it('stops a staging or production build that sets the fake login', async () => {
    for (const appEnv of ['staging', 'production']) {
      stub({ ...LOCAL, VITE_FAKE_LOGIN: '1', APP_ENV: appEnv })
      await expect(build()).rejects.toThrow(/APP_ENV is staging or production/)
    }
  })

  it('stops a build with a public site URL', async () => {
    stub({ ...LOCAL, VITE_FAKE_LOGIN: '1', VITE_SITE_URL: 'https://mail.gggfox.com' })
    await expect(build()).rejects.toThrow(/VITE_SITE_URL on a loopback host/)
  })

  it('allows a local build with the fake login', async () => {
    stub({ ...LOCAL, VITE_FAKE_LOGIN: '1', APP_ENV: 'ci' })
    await expect(guardOnly()).resolves.toBeDefined()
  })

  it('allows a deployed build without the fake login', async () => {
    stub({
      VITE_FAKE_LOGIN: '',
      APP_ENV: 'production',
      VITE_CONVEX_URL: 'https://example-123.convex.cloud',
    })
    await expect(guardOnly()).resolves.toBeDefined()
  })
})

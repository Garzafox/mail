import { describe, expect, it } from 'vitest'
import {
  assertFakeLoginBuild,
  FakeLoginBuildError,
  fakeLoginBuildProblems,
} from './fakeLoginGuard.ts'

const LOCAL = {
  VITE_CONVEX_URL: 'http://localhost:3210',
  VITE_CONVEX_SITE_URL: 'http://[::1]:3211',
  VITE_SITE_URL: 'http://127.0.0.1:4173',
}

describe('fakeLoginBuildProblems', () => {
  it('has no problem when the fake login is off', () => {
    expect(fakeLoginBuildProblems({ APP_ENV: 'production' })).toEqual([])
    expect(fakeLoginBuildProblems({ VITE_FAKE_LOGIN: '', APP_ENV: 'production' })).toEqual([])
  })

  it('has no problem for a local build', () => {
    expect(fakeLoginBuildProblems({ ...LOCAL, VITE_FAKE_LOGIN: '1', APP_ENV: 'ci' })).toEqual([])
    expect(fakeLoginBuildProblems({ ...LOCAL, VITE_FAKE_LOGIN: '1', VITE_SITE_URL: '' })).toEqual(
      [],
    )
  })

  it('names each problem of a deployed build', () => {
    expect(
      fakeLoginBuildProblems({
        VITE_FAKE_LOGIN: '1',
        APP_ENV: 'staging',
        VITE_CONVEX_URL: 'https://a.convex.cloud',
        VITE_SITE_URL: 'https://staging.mail.gggfox.com',
      }),
    ).toEqual([
      'VITE_FAKE_LOGIN: not allowed when APP_ENV is staging or production',
      'VITE_FAKE_LOGIN: needs VITE_CONVEX_URL on a loopback host',
      'VITE_FAKE_LOGIN: needs VITE_CONVEX_SITE_URL on a loopback host',
      'VITE_FAKE_LOGIN: needs VITE_SITE_URL on a loopback host',
    ])
  })

  it('refuses a host that only starts with localhost', () => {
    expect(
      fakeLoginBuildProblems({
        ...LOCAL,
        VITE_FAKE_LOGIN: '1',
        VITE_CONVEX_URL: 'http://localhost.example.test',
      }),
    ).toHaveLength(1)
  })
})

describe('assertFakeLoginBuild', () => {
  it('throws one error with each problem', () => {
    expect(() => {
      assertFakeLoginBuild({ VITE_FAKE_LOGIN: '1' })
    }).toThrow(FakeLoginBuildError)
    expect(() => {
      assertFakeLoginBuild({ ...LOCAL, VITE_FAKE_LOGIN: '1' })
    }).not.toThrow()
  })
})

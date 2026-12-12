import { describe, expect, it } from 'vitest'
import { fakeLoginMode, isLoopbackUrl } from './fakeLogin'

const LOCAL = 'http://localhost:4173'

describe('fakeLoginMode', () => {
  it('is off when nobody asks for it, in each environment', () => {
    for (const appEnv of [undefined, 'local', 'ci', 'staging', 'production']) {
      expect(fakeLoginMode({ requested: false, appEnv, siteUrl: LOCAL })).toBe('off')
    }
  })

  it('is on for a local app env and a loopback site', () => {
    for (const appEnv of ['development', 'local', 'ci', 'test']) {
      expect(fakeLoginMode({ requested: true, appEnv, siteUrl: LOCAL })).toBe('on')
    }
    expect(fakeLoginMode({ requested: true, appEnv: 'ci', siteUrl: 'http://127.0.0.1:3000' })).toBe(
      'on',
    )
  })

  it('refuses staging, production and a missing app env', () => {
    for (const appEnv of [undefined, 'staging', 'production']) {
      expect(fakeLoginMode({ requested: true, appEnv, siteUrl: LOCAL })).toBe('refused')
    }
  })

  it('refuses a site that is not on the loopback host', () => {
    for (const siteUrl of [
      'https://mail.gggfox.com',
      'https://staging.mail.gggfox.com',
      'http://localhost.example.test',
    ]) {
      expect(fakeLoginMode({ requested: true, appEnv: 'local', siteUrl })).toBe('refused')
    }
  })
})

describe('isLoopbackUrl', () => {
  it('accepts only http and https on a loopback host', () => {
    expect(isLoopbackUrl('http://[::1]:3000')).toBe(true)
    expect(isLoopbackUrl('ftp://localhost')).toBe(false)
    expect(isLoopbackUrl('not a url')).toBe(false)
    expect(isLoopbackUrl(undefined)).toBe(false)
  })
})

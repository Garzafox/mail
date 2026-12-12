import { describe, expect, it } from 'vitest'
import { CONVEX_ENV_NAMES } from '../convex/lib/envNames.ts'
import {
  checkConvexConfig,
  FORBIDDEN_NAMES,
  parseEnvironment,
  parseNames,
  REQUIRED_NAMES,
} from './convex-config-check.ts'

const ALL_SET = new Set(REQUIRED_NAMES)

describe('convex config check', () => {
  it('requires each Convex env name except the fake login', () => {
    expect([...REQUIRED_NAMES, ...FORBIDDEN_NAMES].toSorted()).toEqual(
      [...CONVEX_ENV_NAMES].toSorted(),
    )
    expect(REQUIRED_NAMES).not.toContain('E2E_FAKE_LOGIN')
  })

  it('passes when each required name is set', () => {
    const report = checkConvexConfig('production', ALL_SET)
    expect(report.ok).toBe(true)
    expect(report.missing).toEqual([])
    expect(report.lines.at(-1)).toContain('passed for production')
  })

  it('fails and names each missing name', () => {
    const names = new Set(REQUIRED_NAMES.filter((name) => name !== 'RESEND_WEBHOOK_SECRET'))
    const report = checkConvexConfig('production', names)
    expect(report.ok).toBe(false)
    expect(report.missing).toEqual(['RESEND_WEBHOOK_SECRET'])
    expect(report.lines[0]).toBe(
      '::error title=Convex config check::The production Convex deployment has no RESEND_WEBHOOK_SECRET.',
    )
    expect(report.lines.at(-1)).toContain('Nothing was deployed')
  })

  it('fails when the deployment has no names at all', () => {
    const report = checkConvexConfig('staging', parseNames(''))
    expect(report.ok).toBe(false)
    expect(report.missing).toEqual(REQUIRED_NAMES)
  })

  it('fails when the deployment turns on the fake login', () => {
    const report = checkConvexConfig('staging', new Set([...REQUIRED_NAMES, 'E2E_FAKE_LOGIN']))
    expect(report.ok).toBe(false)
    expect(report.forbidden).toEqual(['E2E_FAKE_LOGIN'])
    expect(report.lines[0]).toContain('sets E2E_FAKE_LOGIN')
  })

  it('reads only name lines from the CLI output', () => {
    expect(parseNames('APP_ENV\n  SITE_URL \nNAME=value\nNo environment variables set\n')).toEqual(
      new Set(['APP_ENV', 'SITE_URL']),
    )
  })

  it('accepts only staging and production', () => {
    expect(parseEnvironment('staging')).toBe('staging')
    expect(() => parseEnvironment('local')).toThrow()
  })
})

import { describe, expect, it } from 'vitest'
import { EnvConfigError, parseServerConfig } from '../server/config.ts'

function issuesOf(source: Record<string, string>): readonly string[] {
  try {
    parseServerConfig(source)
  } catch (error) {
    if (error instanceof EnvConfigError) return error.issues
    throw error
  }
  return []
}

describe('server config', () => {
  it('uses defaults when the source is empty', () => {
    expect(parseServerConfig({})).toEqual({ appEnv: 'development', sourceCommit: undefined })
  })

  it('reads valid values', () => {
    expect(parseServerConfig({ APP_ENV: 'production', SOURCE_COMMIT: 'abc123' })).toEqual({
      appEnv: 'production',
      sourceCommit: 'abc123',
    })
  })

  it('treats an empty value as missing', () => {
    expect(parseServerConfig({ SOURCE_COMMIT: '' }).sourceCommit).toBeUndefined()
  })

  it('freezes the config', () => {
    expect(Object.isFrozen(parseServerConfig({}))).toBe(true)
  })

  it('lists every problem in one error', () => {
    const issues = issuesOf({ APP_ENV: 'nope', SOURCE_COMMIT: '' })
    expect(issues).toHaveLength(1)
    expect(issues.join('\n')).toMatch(/APP_ENV/)
  })

  it('does not put a value in the message', () => {
    expect(issuesOf({ APP_ENV: 'secret-value-123' }).join('\n')).not.toContain('secret-value-123')
  })
})

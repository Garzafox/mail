import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { EnvConfigError, parseServerConfig } from '../server/config.ts'
import { ROOT } from './helpers.ts'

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
    expect(parseServerConfig({})).toEqual({
      port: 3000,
      appEnv: 'development',
      sourceCommit: undefined,
      convexUrl: undefined,
    })
  })

  it('reads valid values', () => {
    const config = parseServerConfig({
      PORT: '8080',
      APP_ENV: 'production',
      SOURCE_COMMIT: 'abc123',
      VITE_CONVEX_URL: 'https://example.convex.cloud',
    })
    expect(config).toEqual({
      port: 8080,
      appEnv: 'production',
      sourceCommit: 'abc123',
      convexUrl: 'https://example.convex.cloud',
    })
  })

  it('treats an empty value as missing', () => {
    expect(parseServerConfig({ PORT: '', VITE_CONVEX_URL: '' }).port).toBe(3000)
  })

  it('freezes the config', () => {
    expect(Object.isFrozen(parseServerConfig({}))).toBe(true)
  })

  it('lists every problem in one error', () => {
    const issues = issuesOf({ PORT: 'abc', APP_ENV: 'nope', VITE_CONVEX_URL: 'not a url' })
    expect(issues).toHaveLength(3)
    expect(issues.join('\n')).toMatch(/PORT/)
    expect(issues.join('\n')).toMatch(/APP_ENV/)
    expect(issues.join('\n')).toMatch(/VITE_CONVEX_URL/)
  })

  it('does not put a value in the message', () => {
    expect(issuesOf({ APP_ENV: 'secret-value-123' }).join('\n')).not.toContain('secret-value-123')
  })

  it('fails the server at startup with one message that lists each problem', () => {
    const result = spawnSync(process.execPath, ['server/server.ts'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { PORT: 'abc', APP_ENV: 'nope', VITE_CONVEX_URL: 'not a url' },
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Invalid server environment')
    for (const name of ['PORT', 'APP_ENV', 'VITE_CONVEX_URL']) {
      expect(result.stderr).toContain(name)
    }
    expect(result.stdout).not.toContain('server_started')
  })
})

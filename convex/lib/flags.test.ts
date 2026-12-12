import { describe, expect, it } from 'vitest'
import { FLAGS, flagEnvKey, resolveFlag, type FlagName } from './flags'

const NAME: FlagName = 'hello.read_from_db'

describe('flags', () => {
  it('builds the environment keys', () => {
    expect(flagEnvKey(NAME, 'KILL')).toBe('FLAG_KILL_HELLO_READ_FROM_DB')
    expect(flagEnvKey(NAME, 'SET')).toBe('FLAG_SET_HELLO_READ_FROM_DB')
  })

  it('uses the default', () => {
    expect(resolveFlag(NAME, {})).toEqual({ value: true, source: 'default' })
  })

  it('lets an override win over the default', () => {
    expect(resolveFlag(NAME, { FLAG_SET_HELLO_READ_FROM_DB: 'false' })).toEqual({
      value: false,
      source: 'override',
    })
    expect(resolveFlag(NAME, { FLAG_SET_HELLO_READ_FROM_DB: 'true' }).value).toBe(true)
  })

  it('ignores an override that is not a boolean', () => {
    expect(resolveFlag(NAME, { FLAG_SET_HELLO_READ_FROM_DB: 'maybe' }).source).toBe('default')
  })

  it('lets the kill switch beat the override', () => {
    expect(
      resolveFlag(NAME, { FLAG_KILL_HELLO_READ_FROM_DB: '1', FLAG_SET_HELLO_READ_FROM_DB: 'true' }),
    ).toEqual({ value: false, source: 'kill_switch' })
  })

  it('describes every flag', () => {
    for (const definition of Object.values(FLAGS)) {
      expect(definition.description.length).toBeGreaterThan(10)
    }
  })

  it('keeps mail ingest off by default and lets the owner turn it on or kill it', () => {
    expect(resolveFlag('mail.ingest', {})).toEqual({ value: false, source: 'default' })
    expect(resolveFlag('mail.ingest', { FLAG_SET_MAIL_INGEST: 'true' })).toEqual({
      value: true,
      source: 'override',
    })
    expect(
      resolveFlag('mail.ingest', { FLAG_SET_MAIL_INGEST: 'true', FLAG_KILL_MAIL_INGEST: '1' }),
    ).toEqual({ value: false, source: 'kill_switch' })
  })

  it('keeps mail sending off until the owner turns it on, and lets the kill switch stop it', () => {
    expect(resolveFlag('mail.send', {})).toEqual({ value: false, source: 'default' })
    expect(resolveFlag('mail.send', { FLAG_SET_MAIL_SEND: 'true' })).toEqual({
      value: true,
      source: 'override',
    })
    expect(
      resolveFlag('mail.send', { FLAG_SET_MAIL_SEND: 'true', FLAG_KILL_MAIL_SEND: '1' }),
    ).toEqual({ value: false, source: 'kill_switch' })
  })
})

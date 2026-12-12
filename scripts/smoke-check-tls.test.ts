import type { EventEmitter } from 'node:events'
import { Temporal } from 'temporal-polyfill'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type FakeSocket = EventEmitter & {
  authorized: boolean
  getProtocol: () => string | null
  getPeerCertificate: () => { valid_to: string }
  destroy: ReturnType<typeof vi.fn>
}

const state = vi.hoisted((): { options: unknown[]; sockets: FakeSocket[] } => ({
  options: [],
  sockets: [],
}))

vi.mock('node:tls', async () => {
  const { EventEmitter: Emitter } = await import('node:events')
  return {
    connect: (options: unknown) => {
      state.options.push(options)
      const socket = Object.assign(new Emitter(), {
        authorized: true,
        getProtocol: () => 'TLSv1.3',
        getPeerCertificate: () => ({ valid_to: 'Jan  1 00:00:00 2027 GMT' }),
        destroy: vi.fn(),
      })
      state.sockets.push(socket)
      return socket
    },
  }
})

const { nodeTlsConnector, parseCertEnd, TlsRefusedError } = await import('./smoke-check.ts')

const PROBE = {
  host: 'web.example.test',
  port: 443,
  minVersion: 'TLSv1.2',
  maxVersion: 'TLSv1.3',
} as const

function lastSocket(): FakeSocket {
  const socket = state.sockets.at(-1)
  if (socket === undefined) throw new Error('no socket')
  return socket
}

beforeEach(() => {
  state.options = []
  state.sockets = []
})

describe('nodeTlsConnector', () => {
  it('connects with the host, the SNI name and the version range', () => {
    void nodeTlsConnector(PROBE)
    expect(state.options[0]).toMatchObject({
      host: 'web.example.test',
      port: 443,
      servername: 'web.example.test',
      minVersion: 'TLSv1.2',
      maxVersion: 'TLSv1.3',
    })
  })

  it('reports the protocol, the trust and the end date, then closes the socket', async () => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('secureConnect')
    expect(await result).toEqual({
      protocol: 'TLSv1.3',
      authorized: true,
      validToMs: Temporal.Instant.from('2027-01-01T00:00:00Z').epochMilliseconds,
    })
    expect(lastSocket().destroy).toHaveBeenCalledTimes(1)
  })

  it('rejects on a socket error', async () => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('error', new Error('alert 70'))
    await expect(result).rejects.toThrow('alert 70')
  })

  it('reports an untrusted certificate as not authorized', async () => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('error', Object.assign(new Error('x'), { code: 'CERT_HAS_EXPIRED' }))
    expect(await result).toMatchObject({ authorized: false })
  })

  it('does not set rejectUnauthorized to false', () => {
    void nodeTlsConnector(PROBE)
    expect(state.options[0]).not.toHaveProperty('rejectUnauthorized')
  })

  it.each([
    'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
    'ERR_SSL_UNSUPPORTED_PROTOCOL',
    'ERR_SSL_WRONG_VERSION_NUMBER',
  ])('maps the protocol alert %s to a refusal', async (code) => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('error', Object.assign(new Error('x'), { code }))
    await expect(result).rejects.toBeInstanceOf(TlsRefusedError)
  })

  it.each([
    'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR',
    'ECONNRESET',
    'ENOTFOUND',
    'ETIMEDOUT',
    'ERR_SSL_NO_PROTOCOLS_AVAILABLE',
  ])('does not map %s to a refusal', async (code) => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('error', Object.assign(new Error('x'), { code }))
    await expect(result).rejects.not.toBeInstanceOf(TlsRefusedError)
  })

  it('rejects and closes the socket on a timeout', async () => {
    const result = nodeTlsConnector(PROBE)
    lastSocket().emit('timeout')
    await expect(result).rejects.toThrow('timeout')
    expect(lastSocket().destroy).toHaveBeenCalledTimes(1)
  })
})

describe('parseCertEnd', () => {
  it.each([
    ['Jan  1 00:00:00 2027 GMT', Temporal.Instant.from('2027-01-01T00:00:00Z').epochMilliseconds],
    ['Dec 31 23:59:59 2026 GMT', Temporal.Instant.from('2026-12-31T23:59:59Z').epochMilliseconds],
  ])('reads %s', (text, ms) => {
    expect(parseCertEnd(text)).toBe(ms)
  })

  it.each(['', 'tomorrow', 'Foo  1 00:00:00 2027 GMT', 'Feb 31 00:00:00 2027 GMT'])(
    'gives NaN for "%s"',
    (text) => {
      expect(parseCertEnd(text)).toBeNaN()
    },
  )
})

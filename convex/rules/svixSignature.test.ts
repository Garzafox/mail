import { describe, expect, it } from 'vitest'
import { signSvix, verifySvix, type SvixCheck } from './svixSignature'

const SECRET = `whsec_${btoa('rule-test-key-0123456789abcdef!!')}`
const NOW = 1_800_000_000
const BODY = new TextEncoder().encode('{"type":"email.received"}')

async function check(overrides: Partial<SvixCheck> = {}): Promise<SvixCheck> {
  return {
    secret: SECRET,
    headers: {
      id: 'msg_1',
      timestamp: String(NOW),
      signature: await signSvix(SECRET, 'msg_1', String(NOW), BODY),
    },
    body: BODY,
    nowSeconds: NOW,
    toleranceSeconds: 300,
    ...overrides,
  }
}

describe('verifySvix', () => {
  it('accepts a correct signature', async () => {
    expect(await verifySvix(await check())).toEqual({ ok: true, id: 'msg_1' })
  })

  it('accepts a secret without the whsec_ prefix', async () => {
    const base = await check()
    expect(await verifySvix({ ...base, secret: SECRET.slice('whsec_'.length) })).toMatchObject({
      ok: true,
    })
  })

  it.each(['id', 'timestamp', 'signature'] as const)('refuses a missing %s header', async (key) => {
    const base = await check()
    const result = await verifySvix({ ...base, headers: { ...base.headers, [key]: null } })
    expect(result).toEqual({ ok: false, reason: 'missing_headers' })
  })

  it('refuses an empty id and a header that is too long', async () => {
    const base = await check()
    expect(await verifySvix({ ...base, headers: { ...base.headers, id: '' } })).toEqual({
      ok: false,
      reason: 'missing_headers',
    })
    const long = 'x'.repeat(3000)
    expect(await verifySvix({ ...base, headers: { ...base.headers, signature: long } })).toEqual({
      ok: false,
      reason: 'missing_headers',
    })
  })

  it('refuses a timestamp that is not a number', async () => {
    const base = await check()
    for (const timestamp of ['abc', '1.5', '-1', '']) {
      const result = await verifySvix({ ...base, headers: { ...base.headers, timestamp } })
      expect(result).toEqual({ ok: false, reason: 'bad_timestamp' })
    }
  })

  it('refuses a timestamp outside the window in both directions', async () => {
    const base = await check()
    expect(await verifySvix({ ...base, nowSeconds: NOW + 301 })).toEqual({
      ok: false,
      reason: 'stale_timestamp',
    })
    expect(await verifySvix({ ...base, nowSeconds: NOW - 301 })).toEqual({
      ok: false,
      reason: 'stale_timestamp',
    })
    expect(await verifySvix({ ...base, nowSeconds: NOW + 300 })).toMatchObject({ ok: true })
  })

  it('refuses a secret that is short or not base64', async () => {
    const base = await check()
    for (const secret of ['whsec_c2hvcnQ=', 'whsec_not base64!', '']) {
      expect(await verifySvix({ ...base, secret })).toEqual({ ok: false, reason: 'bad_secret' })
    }
  })

  it('refuses a changed body, id, timestamp or secret', async () => {
    const base = await check()
    const variants: SvixCheck[] = [
      { ...base, body: new TextEncoder().encode('{"type":"email.receivee"}') },
      { ...base, headers: { ...base.headers, id: 'msg_2' } },
      { ...base, headers: { ...base.headers, timestamp: String(NOW + 1) } },
      { ...base, secret: `whsec_${btoa('a-different-key-0123456789abcdef')}` },
    ]
    for (const variant of variants) {
      expect(await verifySvix(variant)).toEqual({ ok: false, reason: 'no_match' })
    }
  })

  it('finds a valid v1 signature in a list and ignores other versions', async () => {
    const base = await check()
    const good = base.headers.signature ?? ''
    const listed = `v2,${good.slice(3)} v1,AAAA v1,@@@@ junk ${good}`
    expect(
      await verifySvix({ ...base, headers: { ...base.headers, signature: listed } }),
    ).toMatchObject({ ok: true })
    const onlyOther = `v2,${good.slice(3)}`
    expect(
      await verifySvix({ ...base, headers: { ...base.headers, signature: onlyOther } }),
    ).toEqual({ ok: false, reason: 'no_match' })
  })

  it('signs only with a valid secret', async () => {
    await expect(signSvix('bad', 'id', '1', BODY)).rejects.toThrow('bad secret')
  })

  it('matches the format of the svix library', async () => {
    expect(await signSvix(SECRET, 'msg_1', String(NOW), BODY)).toMatch(/^v1,[A-Za-z0-9+/]{43}=$/)
  })
})

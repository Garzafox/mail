import { describe, expect, it } from 'vitest'
import {
  type DnsConfig,
  formatReport,
  parseConfig,
  parseDig,
  type RecordType,
  type Resolver,
  runChecks,
  txtValue,
} from './dns-check.ts'

const CONFIG: DnsConfig = {
  domain: 'example.test',
  mailHost: 'mail.example.test',
  dkimSelector: 'sel',
  spfHost: null,
  spfInclude: 'spf.example.test',
  mxHost: 'inbound.example.test',
  mailIp: '203.0.113.7',
}

const KEY = 'fakekey'.repeat(8)

const GOOD: Record<string, string> = {
  'MX example.test': [
    'example.test. 300 IN MX 20 backup.example.test.',
    'example.test. 300 IN MX 10 inbound.example.test.',
  ].join('\n'),
  'TXT example.test': [
    'example.test. 300 IN TXT "v=spf1 include:spf.example.test ~all"',
    'example.test. 300 IN TXT "google-site-verification=abc"',
  ].join('\n'),
  'TXT sel._domainkey.example.test': `sel._domainkey.example.test. 300 IN TXT "v=DKIM1; k=rsa; p=${KEY.slice(0, 20)}" "${KEY.slice(20)}"`,
  'TXT _dmarc.example.test':
    '_dmarc.example.test. 300 IN TXT "v=DMARC1; p=none; rua=mailto:dmarc@example.test"',
  'A mail.example.test': 'mail.example.test. 300 IN A 203.0.113.7',
}

function resolverOf(table: Record<string, string>): Resolver {
  return (name: string, type: RecordType) => {
    const output = table[`${type} ${name}`]
    return output === undefined ? Promise.resolve('') : Promise.resolve(output)
  }
}

async function failedIds(table: Record<string, string>, config: DnsConfig = CONFIG) {
  const checks = await runChecks(config, resolverOf(table))
  return checks.filter((check) => !check.ok).map((check) => check.id)
}

describe('parseDig', () => {
  it('reads the name, type and data of each answer line', () => {
    expect(parseDig('Mail.Example.Test. 300 IN A 203.0.113.7\n')).toEqual([
      { name: 'mail.example.test', type: 'A', data: '203.0.113.7' },
    ])
  })

  it('ignores blank lines, comments and malformed lines', () => {
    expect(parseDig('\n; comment\nnot a record\n\n')).toEqual([])
  })

  it('keeps the CNAME line next to the address lines', () => {
    const records = parseDig('a.test. 60 IN CNAME b.test.\nb.test. 60 IN A 192.0.2.1')
    expect(records.map((r) => r.type)).toEqual(['CNAME', 'A'])
  })
})

describe('txtValue', () => {
  it('joins the quoted chunks without a separator', () => {
    expect(txtValue('"v=DKIM1; p=abc" "def"')).toBe('v=DKIM1; p=abcdef')
  })

  it('returns the text of an unquoted value', () => {
    expect(txtValue('plain')).toBe('plain')
  })
})

describe('runChecks', () => {
  it('passes when each record is right', async () => {
    const checks = await runChecks(CONFIG, resolverOf(GOOD))
    expect(checks.map((c) => [c.id, c.ok])).toEqual([
      ['MX', true],
      ['SPF', true],
      ['DKIM', true],
      ['DMARC', true],
      ['A', true],
    ])
  })

  it('fails the A check on a wrong address', async () => {
    const table = { ...GOOD, 'A mail.example.test': 'mail.example.test. 300 IN A 198.51.100.9' }
    expect(await failedIds(table)).toEqual(['A'])
  })

  it('fails the A check when the expected address is not set', async () => {
    expect(await failedIds(GOOD, { ...CONFIG, mailIp: null })).toEqual(['A'])
  })

  it('fails the MX check when the lowest priority record is another host', async () => {
    const table = {
      ...GOOD,
      'MX example.test':
        'example.test. 300 IN MX 5 other.example.test.\nexample.test. 300 IN MX 10 inbound.example.test.',
    }
    expect(await failedIds(table)).toEqual(['MX'])
  })

  it('passes the MX check with any host when no host is configured', async () => {
    const table = { ...GOOD, 'MX example.test': 'example.test. 300 IN MX 1 any.example.test.' }
    expect(await failedIds(table, { ...CONFIG, mxHost: null })).toEqual([])
  })

  it('fails the MX check when there is no MX record', async () => {
    const { 'MX example.test': _removed, ...table } = GOOD
    expect(await failedIds(table)).toEqual(['MX'])
  })

  it('fails the SPF check with no record, with two records and with a missing include', async () => {
    const none = { ...GOOD, 'TXT example.test': 'example.test. 300 IN TXT "other"' }
    const two = {
      ...GOOD,
      'TXT example.test': [
        'example.test. 300 IN TXT "v=spf1 include:spf.example.test ~all"',
        'example.test. 300 IN TXT "v=spf1 -all"',
      ].join('\n'),
    }
    const wrong = { ...GOOD, 'TXT example.test': 'example.test. 300 IN TXT "v=spf1 -all"' }
    expect(await failedIds(none)).toEqual(['SPF'])
    expect(await failedIds(two)).toEqual(['SPF'])
    expect(await failedIds(wrong)).toEqual(['SPF'])
  })

  it('reads the SPF record at spfHost when the config sets it', async () => {
    const config = { ...CONFIG, spfHost: 'send.example.test', spfInclude: null }
    const { 'TXT example.test': _removed, ...rest } = GOOD
    const table = {
      ...rest,
      'TXT send.example.test': 'send.example.test. 300 IN TXT "v=spf1 ip4:203.0.113.9 ~all"',
    }
    expect(await failedIds(table, config)).toEqual([])
    expect(await failedIds(rest, config)).toEqual(['SPF'])
  })

  it('fails the DKIM check on a missing or revoked key', async () => {
    const { 'TXT sel._domainkey.example.test': _removed, ...missing } = GOOD
    const revoked = {
      ...GOOD,
      'TXT sel._domainkey.example.test': 'x. 300 IN TXT "v=DKIM1; k=rsa; p="',
    }
    expect(await failedIds(missing)).toEqual(['DKIM'])
    expect(await failedIds(revoked)).toEqual(['DKIM'])
  })

  it('fails the DMARC check on a missing record and on a record with no policy', async () => {
    const { 'TXT _dmarc.example.test': _removed, ...missing } = GOOD
    const noPolicy = { ...GOOD, 'TXT _dmarc.example.test': '_dmarc.x. 300 IN TXT "v=DMARC1;"' }
    expect(await failedIds(missing)).toEqual(['DMARC'])
    expect(await failedIds(noPolicy)).toEqual(['DMARC'])
  })

  it('fails every check when the lookups fail', async () => {
    const broken: Resolver = () => Promise.reject(new Error('timeout'))
    const checks = await runChecks(CONFIG, broken)
    expect(checks.every((c) => !c.ok)).toBe(true)
    expect(checks[0]?.detail).toContain('lookup failed')
  })

  it('does not hide a failed check behind a passed one', async () => {
    const table = { ...GOOD, 'A mail.example.test': '' }
    const checks = await runChecks(CONFIG, resolverOf(table))
    expect(checks.map((c) => c.ok)).toEqual([true, true, true, true, false])
  })
})

describe('formatReport', () => {
  it('prints pass or fail for each record and a total', async () => {
    const table = { ...GOOD, 'A mail.example.test': '' }
    const report = formatReport(await runChecks(CONFIG, resolverOf(table)))
    expect(report.lines.filter((line) => line.startsWith('pass '))).toHaveLength(4)
    expect(report.lines.filter((line) => line.startsWith('fail '))).toHaveLength(1)
    expect(report.ok).toBe(false)
  })

  it('reports ok when each check passes', async () => {
    expect(formatReport(await runChecks(CONFIG, resolverOf(GOOD))).ok).toBe(true)
  })
})

describe('parseConfig', () => {
  it('accepts a valid config', () => {
    expect(parseConfig(CONFIG)).toEqual(CONFIG)
  })

  it('refuses a domain that dig could read as an option', () => {
    expect(() => parseConfig({ ...CONFIG, domain: '-x.test' })).toThrow()
    expect(() => parseConfig({ ...CONFIG, mailHost: 'a b.test' })).toThrow()
  })

  it('refuses an address that is not IPv4', () => {
    expect(() => parseConfig({ ...CONFIG, mailIp: 'not-an-ip' })).toThrow()
  })

  it('refuses an unknown key', () => {
    expect(() => parseConfig({ ...CONFIG, extra: 1 })).toThrow()
  })
})

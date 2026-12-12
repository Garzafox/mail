import { z } from 'zod'

export type RecordType = 'A' | 'MX' | 'TXT'
export type Resolver = (name: string, type: RecordType) => Promise<string>
export type DnsRecord = { name: string; type: string; data: string }
export type CheckId = 'MX' | 'SPF' | 'DKIM' | 'DMARC' | 'A'
export type Check = { id: CheckId; ok: boolean; detail: string }

const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/

const hostname = z.string().regex(HOST)

const configSchema = z
  .object({
    domain: hostname,
    mailHost: hostname,
    dkimSelector: z.string().regex(/^[a-z0-9-]+$/),
    spfHost: hostname.nullable(),
    spfInclude: hostname.nullable(),
    mxHost: hostname.nullable(),
    mailIp: z.string().regex(IPV4).nullable(),
  })
  .strict()

export type DnsConfig = z.infer<typeof configSchema>

export function parseConfig(input: unknown): DnsConfig {
  return configSchema.parse(input)
}

const normalize = (name: string) => name.trim().toLowerCase().replace(/\.$/, '')

export function parseDig(output: string): DnsRecord[] {
  return output.split('\n').flatMap((line) => {
    const match = /^(\S+)\s+\d+\s+IN\s+(\S+)\s+(.+)$/.exec(line.trim())
    if (match === null) return []
    const [, name = '', type = '', data = ''] = match
    return [{ name: normalize(name), type: type.toUpperCase(), data: data.trim() }]
  })
}

export function txtValue(data: string): string {
  const chunks = [...data.matchAll(/"([^"]*)"/g)].map((match) => match[1] ?? '')
  return chunks.length === 0 ? data : chunks.join('')
}

async function lookup(resolver: Resolver, name: string, type: RecordType): Promise<DnsRecord[]> {
  const records = parseDig(await resolver(name, type))
  return records.filter((record) => record.type === type)
}

async function txtValues(resolver: Resolver, name: string): Promise<string[]> {
  const records = await lookup(resolver, name, 'TXT')
  return records.map((record) => txtValue(record.data))
}

const pass = (id: CheckId, detail: string): Check => ({ id, ok: true, detail })
const fail = (id: CheckId, detail: string): Check => ({ id, ok: false, detail })

async function checkMx(config: DnsConfig, resolver: Resolver): Promise<Check> {
  const records = await lookup(resolver, config.domain, 'MX')
  const parsed = records.flatMap((record) => {
    const [priority = '', host = ''] = record.data.split(/\s+/)
    return /^\d+$/.test(priority) ? [{ priority: Number(priority), host: normalize(host) }] : []
  })
  const lowest = parsed.sort((a, b) => a.priority - b.priority)[0]
  if (lowest === undefined) return fail('MX', `no MX record for ${config.domain}`)
  if (config.mxHost !== null && lowest.host !== config.mxHost) {
    return fail('MX', `the lowest priority MX is ${lowest.host}, expected ${config.mxHost}`)
  }
  return pass('MX', `the lowest priority MX is ${lowest.host}`)
}

async function checkSpf(config: DnsConfig, resolver: Resolver): Promise<Check> {
  const host = config.spfHost ?? config.domain
  const spf = (await txtValues(resolver, host)).filter((value) =>
    value.toLowerCase().startsWith('v=spf1'),
  )
  if (spf.length === 0) return fail('SPF', `no SPF record for ${host}`)
  if (spf.length > 1) return fail('SPF', `${spf.length} SPF records, expected 1`)
  const include = config.spfInclude
  if (include !== null && !spf.join('').toLowerCase().includes(`include:${include}`)) {
    return fail('SPF', `the SPF record has no include:${include}`)
  }
  return pass('SPF', `one SPF record at ${host}`)
}

async function checkDkim(config: DnsConfig, resolver: Resolver): Promise<Check> {
  const name = `${config.dkimSelector}._domainkey.${config.domain}`
  const values = await txtValues(resolver, name)
  const hasKey = values.some((value) => /(?:^|;)\s*p=\s*[A-Za-z0-9+/=]{16,}/.test(value))
  return hasKey ? pass('DKIM', `a key at ${name}`) : fail('DKIM', `no public key at ${name}`)
}

async function checkDmarc(config: DnsConfig, resolver: Resolver): Promise<Check> {
  const name = `_dmarc.${config.domain}`
  const values = await txtValues(resolver, name)
  const dmarc = values.filter((value) => value.toUpperCase().startsWith('V=DMARC1'))
  const hasPolicy = dmarc.some((value) => /;\s*p=(?:none|quarantine|reject)\b/i.test(value))
  if (dmarc.length === 0) return fail('DMARC', `no DMARC record at ${name}`)
  return hasPolicy ? pass('DMARC', `a policy at ${name}`) : fail('DMARC', `no policy at ${name}`)
}

async function checkMailHost(config: DnsConfig, resolver: Resolver): Promise<Check> {
  const expected = config.mailIp
  if (expected === null) return fail('A', 'no expected address in the config')
  const addresses = (await lookup(resolver, config.mailHost, 'A')).map((record) => record.data)
  if (addresses.includes(expected)) return pass('A', `${config.mailHost} points to the server`)
  const found = addresses.length === 0 ? 'no A record' : addresses.join(', ')
  return fail('A', `${config.mailHost} has ${found}, expected ${expected}`)
}

async function guarded(id: CheckId, run: () => Promise<Check>): Promise<Check> {
  try {
    return await run()
  } catch {
    return fail(id, 'lookup failed')
  }
}

export async function runChecks(config: DnsConfig, resolver: Resolver): Promise<Check[]> {
  return Promise.all([
    guarded('MX', () => checkMx(config, resolver)),
    guarded('SPF', () => checkSpf(config, resolver)),
    guarded('DKIM', () => checkDkim(config, resolver)),
    guarded('DMARC', () => checkDmarc(config, resolver)),
    guarded('A', () => checkMailHost(config, resolver)),
  ])
}

export function formatReport(checks: readonly Check[]): { lines: string[]; ok: boolean } {
  const lines = checks.map((c) => `${c.ok ? 'pass' : 'fail'} ${c.id}: ${c.detail}`)
  return { lines, ok: checks.every((c) => c.ok) }
}

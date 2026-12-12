import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isScalar, isSeq, parse, parseDocument } from 'yaml'
import { CONVEX_SECRET_NAMES } from '../convex/lib/env.ts'
import { read, ROOT } from './helpers.ts'

const HOLDERS = ['owner', 'offline'] as const

const TABLE: Readonly<Record<string, readonly string[]>> = {
  'prod.enc.yaml': ['ci_prod'],
  'prod.ci.enc.yaml': ['ci_prod'],
  'staging.ci.enc.yaml': ['ci_staging'],
}

const KEY_NAMES: Readonly<Record<string, readonly string[]>> = {
  'prod.enc.yaml': CONVEX_SECRET_NAMES,
  'prod.ci.enc.yaml': ['CONVEX_DEPLOY_KEY', 'DOKPLOY_API_KEY', 'DOKPLOY_APP_ID'],
  'staging.ci.enc.yaml': ['CONVEX_DEPLOY_KEY', 'DOKPLOY_API_KEY', 'DOKPLOY_APP_ID'],
}

const AGE_PUBLIC_KEY = /^age1[02-9ac-hj-np-z]{58}$/
const PLACEHOLDER_KEY = /^PLACEHOLDER_AGE_KEY_[A-Z0-9_]+$/
const PLACEHOLDER_VALUE = 'PLACEHOLDER'
const CIPHERTEXT = /^ENC\[AES256_GCM,data:.+,type:str\]$/

export function anchorsOf(text: string): Map<string, string> {
  const keys = parseDocument(text).get('keys')
  const anchors = new Map<string, string>()
  if (!isSeq(keys)) return anchors
  for (const item of keys.items) {
    if (isScalar(item) && item.anchor && typeof item.value === 'string') {
      anchors.set(item.anchor, item.value)
    }
  }
  return anchors
}

type Rule = { pathRegex: RegExp; recipients: readonly string[] }

export function rulesOf(text: string): Rule[] {
  const rules: unknown = recordOf(parse(text))['creation_rules']
  if (!Array.isArray(rules)) return []
  return rules.map((rule) => {
    const fields = recordOf(rule)
    const age: unknown = fields['age']
    return {
      pathRegex: new RegExp(String(fields['path_regex'])),
      recipients: Array.isArray(age) ? age.map(String) : [],
    }
  })
}

export function keyMode(keys: readonly string[]): 'placeholder' | 'real' | 'mixed' {
  if (keys.length > 0 && keys.every((key) => PLACEHOLDER_KEY.test(key))) return 'placeholder'
  if (keys.length > 0 && keys.every((key) => AGE_PUBLIC_KEY.test(key))) return 'real'
  return 'mixed'
}

export function badValues(
  data: Readonly<Record<string, unknown>>,
  mode: 'placeholder' | 'real',
): string[] {
  return Object.entries(data)
    .filter(([name]) => name !== 'sops')
    .filter(([, value]) =>
      mode === 'placeholder'
        ? value !== PLACEHOLDER_VALUE
        : typeof value !== 'string' || !CIPHERTEXT.test(value),
    )
    .map(([name]) => name)
}

function recordOf(value: unknown): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value))
}

function sopsRecipients(data: Readonly<Record<string, unknown>>): Set<string> {
  const age = recordOf(data['sops'])['age']
  const entries: unknown[] = Array.isArray(age) ? age : []
  return new Set(entries.map((entry) => String(recordOf(entry)['recipient'])))
}

const config = read('.sops.yaml')
const anchors = anchorsOf(config)
const rules = rulesOf(config)
const mode = keyMode([...anchors.values()])
const secretsDir = join(ROOT, 'secrets')
const files = existsSync(secretsDir)
  ? readdirSync(secretsDir).filter((file) => file.endsWith('.enc.yaml'))
  : []
const docs = read('docs/secrets.md')

function keyOf(alias: string): string {
  return anchors.get(alias) ?? `missing anchor &${alias}`
}

function expectedRecipients(file: string): Set<string> {
  return new Set([...HOLDERS, ...(TABLE[file] ?? [])].map(keyOf))
}

function dataOf(file: string): Readonly<Record<string, unknown>> {
  return recordOf(parse(read(`secrets/${file}`)))
}

describe('.sops.yaml keys', () => {
  it('has an anchor for each holder and machine key', () => {
    expect([...anchors.keys()].sort()).toEqual(
      [...new Set([...HOLDERS, ...Object.values(TABLE).flat()])].sort(),
    )
  })

  it('holds only placeholders or only real age public keys', () => {
    expect(mode).not.toBe('mixed')
  })

  it('never holds an age private key', () => {
    expect(config).not.toMatch(/AGE-SECRET-KEY-/i)
  })
})

describe('creation rules', () => {
  it('match exactly one file each, and each file matches one rule', () => {
    for (const rule of rules) {
      const hits = Object.keys(TABLE).filter((file) => rule.pathRegex.test(`secrets/${file}`))
      expect(hits, String(rule.pathRegex)).toHaveLength(1)
    }
    for (const file of Object.keys(TABLE)) {
      const hits = rules.filter((rule) => rule.pathRegex.test(`secrets/${file}`))
      expect(hits, file).toHaveLength(1)
      expect(new Set(hits[0]?.recipients), file).toEqual(expectedRecipients(file))
    }
  })
})

describe('secrets/ files', () => {
  it('has exactly the files in the table', () => {
    expect([...files].sort()).toEqual(Object.keys(TABLE).sort())
  })

  it.each(Object.keys(TABLE))('%s holds exactly its key names', (file) => {
    const names = Object.keys(dataOf(file)).filter((name) => name !== 'sops')
    expect(names.sort()).toEqual([...(KEY_NAMES[file] ?? [])].sort())
  })

  it.each(Object.keys(TABLE))('%s holds no plain value', (file) => {
    expect(mode).not.toBe('mixed')
    if (mode === 'mixed') return
    expect(badValues(dataOf(file), mode)).toEqual([])
  })

  it.each(Object.keys(TABLE))('%s has the recipients of its rule', (file) => {
    const data = dataOf(file)
    if (mode === 'placeholder') {
      expect(data['sops']).toBeUndefined()
      return
    }
    expect(sopsRecipients(data)).toEqual(expectedRecipients(file))
  })
})

describe('docs/secrets.md', () => {
  it.each(Object.keys(TABLE))('names %s and each of its keys', (file) => {
    expect(docs).toContain(`secrets/${file}`)
    for (const name of KEY_NAMES[file] ?? []) expect(docs, name).toContain(`\`${name}\``)
  })

  it('names each recipient', () => {
    for (const alias of anchors.keys()) expect(docs, alias).toContain(`\`${alias}\``)
  })
})

describe('checks of the recipients test', () => {
  const real = `age1${'q'.repeat(58)}`

  it('sorts keys into placeholder, real and mixed', () => {
    expect(keyMode(['PLACEHOLDER_AGE_KEY_OWNER'])).toBe('placeholder')
    expect(keyMode([real])).toBe('real')
    expect(keyMode([real, 'PLACEHOLDER_AGE_KEY_OWNER'])).toBe('mixed')
    expect(keyMode(['age1notbech32'])).toBe('mixed')
    expect(keyMode([])).toBe('mixed')
  })

  it('refuses a plain value in placeholder mode and in real mode', () => {
    expect(badValues({ A: 'PLACEHOLDER', B: 'leaked' }, 'placeholder')).toEqual(['B'])
    expect(
      badValues({ A: 'ENC[AES256_GCM,data:x,iv:y,tag:z,type:str]', B: 'leaked' }, 'real'),
    ).toEqual(['B'])
  })

  it('reads anchors and the aliases of a rule', () => {
    const text = [
      'keys:',
      '  - &a PLACEHOLDER_AGE_KEY_A',
      'creation_rules:',
      '  - path_regex: ^secrets/x\\.enc\\.yaml$',
      '    age:',
      '      - *a',
    ].join('\n')
    expect(anchorsOf(text)).toEqual(new Map([['a', 'PLACEHOLDER_AGE_KEY_A']]))
    expect(rulesOf(text)[0]?.recipients).toEqual(['PLACEHOLDER_AGE_KEY_A'])
  })
})

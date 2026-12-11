import { describe, expect, it } from 'vitest'
import { read, repoFiles } from './helpers.ts'

const ADDRESS = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g

const RESERVED_DOMAIN = /(^|\.)(example\.(com|net|org)|example|test|invalid|localhost)$/i

const NOT_AN_ADDRESS = new Set(['git@github.com', 'noreply@anthropic.com'])

const FIXTURE = [
  /^tests\//,
  /^e2e\//,
  /^tooling\/lint-canaries\//,
  /^secrets\//,
  /\.test\.tsx?$/,
  /\.spec\.tsx?$/,
  /^\.env\.example$/,
]

export function realLookingAddresses(text: string): string[] {
  return [...text.matchAll(ADDRESS)]
    .filter((match) => !NOT_AN_ADDRESS.has(match[0]))
    .filter((match) => !RESERVED_DOMAIN.test(match[1] ?? ''))
    .map((match) => match[0])
}

describe('fixture addresses', () => {
  const files = repoFiles().filter((file) => FIXTURE.some((pattern) => pattern.test(file)))

  it('scans the fixture files', () => {
    expect(files).toContain('.env.example')
    expect(files).toContain('secrets/prod.enc.yaml')
  })

  it.each(files)('%s uses only reserved domains', (file) => {
    expect(realLookingAddresses(read(file))).toEqual([])
  })
})

describe('the address check', () => {
  const at = (local: string, domain: string) => [local, domain].join('@')

  it('refuses a real-looking address', () => {
    expect(realLookingAddresses(`write to ${at('ana', 'gmail.com')} now`)).toEqual([
      at('ana', 'gmail.com'),
    ])
    expect(realLookingAddresses(at('a', 'b.mx'))).toEqual([at('a', 'b.mx')])
    expect(realLookingAddresses(at('a', 'example.test.mx'))).toEqual([at('a', 'example.test.mx')])
  })

  it('allows reserved domains', () => {
    expect(
      realLookingAddresses(
        [
          at('owner', 'example.test'),
          at('dev', 'example.com'),
          at('x', 'mail.example.test'),
          at('y', 'site.invalid'),
        ].join(' '),
      ),
    ).toEqual([])
  })
})

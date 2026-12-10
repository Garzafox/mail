import { ESLint } from 'eslint'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { repoFiles, read, ROOT } from './helpers.ts'

const eslint = new ESLint({ cwd: ROOT, ignore: false })

async function envMessages(file: string): Promise<string[]> {
  const [result] = await eslint.lintFiles([join(ROOT, file)])
  return (result?.messages ?? [])
    .filter((message) => message.ruleId === 'no-restricted-syntax' && /env/i.test(message.message))
    .map((message) => message.message)
}

describe('env lint ban', () => {
  it.each(['tooling/lint-canaries/env-process.ts', 'tooling/lint-canaries/env-import-meta.ts'])(
    'fails on a direct read in %s',
    { timeout: 60_000 },
    async (file) => {
      expect(await envMessages(file)).toHaveLength(1)
    },
  )

  it.each([
    'server/config.ts',
    'convex/lib/env.ts',
    'src/global/env.ts',
    'playwright.config.ts',
    '.github/actions/ai-review-report/report.ts',
  ])('allows a read in %s', { timeout: 60_000 }, async (file) => {
    expect(await envMessages(file)).toEqual([])
  })
})

describe('env enumeration ban', () => {
  const BAD = [
    'const a = { ...process.env }',
    'const b = Object.keys(process.env)',
    'const c = Object.entries(process.env)',
    'const { ...d } = process.env',
    'for (const key in process.env) key',
  ]

  it.each(BAD)('fails on %s, even in the env module', { timeout: 60_000 }, async (code) => {
    const [result] = await eslint.lintText(code, { filePath: join(ROOT, 'convex/lib/env.ts') })
    const messages = (result?.messages ?? []).map((message) => message.message)
    expect(messages.filter((message) => message.includes('Do not enumerate'))).toHaveLength(1)
  })

  it('fails on the canary', { timeout: 60_000 }, async () => {
    const messages = await envMessages('tooling/lint-canaries/convex/env-enumerate.ts')
    expect(messages.filter((message) => message.includes('Do not enumerate'))).toHaveLength(
      BAD.length,
    )
  })
})

describe('client bundle', () => {
  it('never imports a server module or a Convex env module', () => {
    const offenders = repoFiles()
      .filter((file) => /^src\/.*\.(ts|tsx)$/.test(file))
      .filter((file) => /from '[^']*(server\/|convex\/lib\/env)/.test(read(file)))
    expect(offenders).toEqual([])
  })
})

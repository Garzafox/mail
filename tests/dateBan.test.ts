import { ESLint } from 'eslint'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROOT } from './helpers.ts'

const eslint = new ESLint({ cwd: ROOT, ignore: false })

async function dateMessages(file: string): Promise<string[]> {
  const [result] = await eslint.lintFiles([join(ROOT, file)])
  return (result?.messages ?? [])
    .filter((message) => message.message.includes('Do not use Date'))
    .map((message) => message.message)
}

describe('Date ban', () => {
  it.each([
    'tooling/lint-canaries/date-new.ts',
    'tooling/lint-canaries/date-now.ts',
    'tooling/lint-canaries/date-type.ts',
  ])('fails on Date in %s', { timeout: 60_000 }, async (file) => {
    expect(await dateMessages(file)).toHaveLength(1)
  })

  it.each(['convex/lib/time.ts', 'convex/lib/time.test.ts'])(
    'allows Date in %s',
    { timeout: 60_000 },
    async (file) => {
      expect(await dateMessages(file)).toEqual([])
    },
  )

  it.each(['src/main.tsx', 'server/handler.ts', 'convex/hello.ts'])(
    'bans Date in the config of %s',
    { timeout: 60_000 },
    async (file) => {
      const config: unknown = await eslint.calculateConfigForFile(join(ROOT, file))
      const text = JSON.stringify(config)
      expect(text).toContain('"no-restricted-globals":[2,{"name":"Date"')
      expect(text).toContain('TSTypeReference[typeName.name=')
    },
  )

  it('keeps the ban in the files that may read env', { timeout: 60_000 }, async () => {
    const config: unknown = await eslint.calculateConfigForFile(join(ROOT, 'server/config.ts'))
    expect(JSON.stringify(config)).toContain('TSTypeReference[typeName.name=')
  })
})

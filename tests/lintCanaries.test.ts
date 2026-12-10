import { ESLint } from 'eslint'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CANARIES, GUARDED_RULES } from '../tooling/lint-canaries/manifest.ts'
import { ROOT } from './helpers.ts'

const DIR = join(ROOT, 'tooling/lint-canaries')

function listCanaries(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return listCanaries(full)
    return /\.(ts|tsx)$/.test(entry) && entry !== 'manifest.ts' ? [relative(DIR, full)] : []
  })
}

function ruleEntry(config: unknown, rule: string): unknown {
  if (typeof config !== 'object' || config === null || !('rules' in config)) return undefined
  const rules: unknown = config.rules
  if (typeof rules !== 'object' || rules === null) return undefined
  return Object.entries(rules).find(([name]) => name === rule)?.[1]
}

function isError(entry: unknown): boolean {
  const level: unknown = Array.isArray(entry) ? entry[0] : entry
  return level === 2 || level === 'error'
}

const eslint = new ESLint({ cwd: ROOT, ignore: false })

async function firedRules(canary: string): Promise<string[]> {
  const [result] = await eslint.lintFiles([join(DIR, canary)])
  return [...new Set((result?.messages ?? []).map((m) => m.ruleId ?? 'none'))]
}

describe('lint canaries', () => {
  it('has a manifest entry for every canary file and the reverse', () => {
    expect(listCanaries(DIR).sort()).toEqual(Object.keys(CANARIES).sort())
  })

  it.each(Object.entries(CANARIES))(
    '%s still fires %j',
    { timeout: 60_000 },
    async (file, rules) => {
      const fired = await firedRules(file)
      for (const rule of rules) expect(fired, `${rule} stopped firing`).toContain(rule)
    },
  )

  it('covers every guarded rule', () => {
    const covered = new Set(Object.values(CANARIES).flat())
    expect(GUARDED_RULES.filter((rule) => !covered.has(rule))).toEqual([])
  })

  it('has every guarded rule enabled as an error in the real config', async () => {
    const configs = await Promise.all(
      ['src/features/hello/GreetingPanel.tsx', 'convex/hello.ts'].map((file) =>
        eslint.calculateConfigForFile(join(ROOT, file)),
      ),
    )
    const off = GUARDED_RULES.filter(
      (rule) => !configs.some((config) => isError(ruleEntry(config, rule))),
    )
    expect(off).toEqual([])
  })
})

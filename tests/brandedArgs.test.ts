import { ESLint, Linter } from 'eslint'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import rule from '../eslint-rules/branded-args.ts'
import { ROOT } from './helpers.ts'

const linter = new Linter()

function messages(code: string): unknown[] {
  return linter.verify(
    code,
    [
      {
        files: ['**/*.ts'],
        plugins: { project: { rules: { 'branded-args': rule } } },
        rules: { 'project/branded-args': 'error' },
      },
    ],
    'fn.ts',
  )
}

describe('project/branded-args', () => {
  it.each([
    'x = { args: { email: v.string() } }',
    'x = { args: { emails: v.array(v.string()) } }',
    'x = { args: { inviteToken: v.optional(v.string()) } }',
    'x = { args: { tokens: v.optional(v.array(v.string())) } }',
    'x = { args: { id: v.string() } }',
    'x = { args: { userId: v.string() } }',
    'x = { args: { userIds: v.array(v.string()) } }',
    'x = { args: { "userId": v.string() } }',
    'x = { args: { filter: v.object({ ownerId: v.string() }) } }',
  ])('fails on %s', (code) => {
    expect(messages(code)).toHaveLength(1)
  })

  it.each([
    'x = { args: { email: vEmail } }',
    'x = { args: { token: brandedString("SessionToken") } }',
    'x = { args: { userId: v.id("users") } }',
    'x = { args: { userIds: v.array(v.id("users")) } }',
    'x = { args: { name: v.string() } }',
    'x = { args: { idea: v.string() } }',
    'x = { args: { Id: v.number() } }',
    'x = { fields: { userId: v.string() } }',
    'x = { userId: v.string() }',
  ])('passes on %s', (code) => {
    expect(messages(code)).toEqual([])
  })
})

describe('project/branded-args canary', () => {
  it('stays clean for brand validators', { timeout: 60_000 }, async () => {
    const eslint = new ESLint({ cwd: ROOT, ignore: false })
    const [result] = await eslint.lintFiles([
      join(ROOT, 'tooling/lint-canaries/convex/branded-args-ok.ts'),
    ])
    const fired = (result?.messages ?? []).filter((m) => m.ruleId === 'project/branded-args')
    expect(fired).toEqual([])
  })
})

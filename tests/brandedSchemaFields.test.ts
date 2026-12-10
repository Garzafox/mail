import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'
import rule from '../eslint-rules/branded-schema-fields.ts'

const linter = new Linter()

function messages(code: string): unknown[] {
  return linter.verify(
    code,
    [
      {
        files: ['**/*.ts'],
        plugins: { project: { rules: { 'branded-schema-fields': rule } } },
        rules: { 'project/branded-schema-fields': 'error' },
      },
    ],
    'schema.ts',
  )
}

describe('project/branded-schema-fields', () => {
  it.each([
    'x = { email: v.string() }',
    'x = { inviteToken: v.optional(v.string()) }',
    'x = { emails: v.array(v.string()) }',
    'x = { tokens: v.optional(v.array(v.string())) }',
    'x = { "userEmail": v.string() }',
  ])('fails on %s', (code) => {
    expect(messages(code)).toHaveLength(1)
  })

  it.each([
    'x = { email: vEmail }',
    'x = { token: brandedString("SessionToken") }',
    'x = { name: v.string() }',
    'x = { email: v.number() }',
    'x = { email: v.optional(vEmail) }',
  ])('passes on %s', (code) => {
    expect(messages(code)).toEqual([])
  })
})

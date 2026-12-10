import { describe, expect, it } from 'vitest'
import { read, repoFiles } from './helpers.ts'

const isYaml = (f: string) => f.endsWith('.yml') || f.endsWith('.yaml')
const isShell = (f: string) => f.endsWith('.sh')
const PIN_NOTE = /^\s*-?\s*uses:\s*\S+@[0-9a-f]{40} # v[\w.]+\s*$/

export function commentLines(text: string, shell: boolean): string[] {
  return text.split('\n').filter((line, index) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('#')) return false
    return !(shell && index === 0 && trimmed.startsWith('#!'))
  })
}

describe('no comments in YAML and shell files', () => {
  const files = repoFiles().filter((f) => (isYaml(f) || isShell(f)) && f !== 'pnpm-lock.yaml')

  it.each(files)('%s has no comment line', (file) => {
    expect(commentLines(read(file), isShell(file))).toEqual([])
  })

  it('allows only the version note after a pinned action', () => {
    expect(PIN_NOTE.test('      - uses: a/b@' + 'a'.repeat(40) + ' # v1.2.3')).toBe(true)
    expect(commentLines('#!/bin/sh\n# note', true)).toEqual(['# note'])
  })
})

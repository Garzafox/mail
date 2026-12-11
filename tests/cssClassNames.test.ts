import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { repoFiles } from './helpers.ts'

const MODULE_IMPORT = /import styles from '\.\/([\w.-]+\.module\.css)'/
const CLASS_USE = /\bc\('([\w-]+)'\)/g
const CLASS_DEFINITION = /\.([A-Za-z][\w-]*)/g

export function missingClasses(source: string, css: string): string[] {
  const defined = new Set([...css.matchAll(CLASS_DEFINITION)].map((match) => match[1]))
  const used = [...source.matchAll(CLASS_USE)].map((match) => match[1] ?? '')
  return [...new Set(used)].filter((name) => !defined.has(name))
}

const components = repoFiles().filter(
  (file) => file.startsWith('src/') && file.endsWith('.tsx') && !file.endsWith('.test.tsx'),
)
const pairs = components.flatMap((file) => {
  const source = readFileSync(file, 'utf8')
  const name = MODULE_IMPORT.exec(source)?.[1]
  return name === undefined ? [] : [{ file, source, css: join(dirname(file), name) }]
})

describe('CSS class names', () => {
  it('finds the components that use a CSS module', () => {
    expect(pairs.length).toBeGreaterThan(5)
  })

  it.each(pairs)('$file uses only classes that its module defines', ({ source, css }) => {
    expect(missingClasses(source, readFileSync(css, 'utf8'))).toEqual([])
  })

  it('names a class that the module lacks', () => {
    expect(missingClasses("c('a') c('nav')", '.a { color: red }')).toEqual(['nav'])
  })
})

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

const files = walk('src')
const modules = files.filter((file) => file.endsWith('.module.css'))
const sources = files.filter(
  (file) => /\.tsx?$/.test(file) && !file.endsWith('.test.tsx') && !file.endsWith('.gen.ts'),
)

describe('CSS module rules', () => {
  it('finds the CSS modules', () => {
    expect(modules.length).toBeGreaterThan(0)
  })

  it.each(modules)('%s writes no raw color', (file) => {
    const css = readFileSync(file, 'utf8')
    expect(css.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch|lab)a?\(/gi) ?? []).toEqual([])
  })

  it.each(modules)('%s uses no :global and no !important', (file) => {
    const css = readFileSync(file, 'utf8')
    expect(css).not.toMatch(/:global|!important/)
  })

  it.each(modules)('%s styles state with data attributes, not react-aria class names', (file) => {
    expect(readFileSync(file, 'utf8')).not.toMatch(/\.react-aria-/)
  })

  it.each(sources)('%s sets no inline style (the CSP blocks it)', (file) => {
    expect(readFileSync(file, 'utf8')).not.toMatch(/\bstyle=\{/)
  })

  it('imports React Aria Components by subpath only', () => {
    for (const file of sources) {
      const code = readFileSync(file, 'utf8')
      expect(code).not.toMatch(/from 'react-aria-components'/)
    }
  })
})

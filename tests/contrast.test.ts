import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

export function parseTokens(block: string): Record<string, string> {
  const tokens: Record<string, string> = {}
  for (const [, name, value] of block.matchAll(/--(color-[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    if (name && value) tokens[name] = value.toLowerCase()
  }
  return tokens
}

function channel(hex: string, start: number): number {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const body = hex.slice(1)
  return 0.2126 * channel(body, 0) + 0.7152 * channel(body, 2) + 0.0722 * channel(body, 4)
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

const darkStart = css.indexOf('prefers-color-scheme: dark')
const light = parseTokens(css.slice(0, darkStart))
const dark = { ...light, ...parseTokens(css.slice(darkStart)) }

const TEXT_PAIRS: [string, string][] = [
  ['color-text', 'color-bg'],
  ['color-text', 'color-surface'],
  ['color-muted', 'color-bg'],
  ['color-muted', 'color-surface'],
  ['color-accent', 'color-bg'],
  ['color-on-accent', 'color-accent'],
  ['color-on-selected', 'color-selected'],
  ['color-text', 'color-selected'],
  ['color-danger', 'color-bg'],
  ['color-danger', 'color-surface'],
]

const UI_PAIRS: [string, string][] = [
  ['color-border', 'color-bg'],
  ['color-border', 'color-surface'],
  ['color-accent', 'color-surface'],
  ['color-accent', 'color-selected'],
  ['color-danger', 'color-bg'],
]

function ratio(theme: Record<string, string>, [fg, bg]: [string, string]): number {
  const front = theme[fg]
  const back = theme[bg]
  if (!front || !back) throw new Error('Missing token in pair')
  return contrast(front, back)
}

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme contrast (WCAG 2.2 AA)', (_name, theme) => {
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(theme, [fg, bg])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(UI_PAIRS)('%s on %s is at least 3:1', (fg, bg) => {
    expect(ratio(theme, [fg, bg])).toBeGreaterThanOrEqual(3)
  })
})

describe('contrast helpers', () => {
  it('computes known ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrast('#ffffff', '#ffffff')).toBe(1)
  })

  it('reads tokens from both themes', () => {
    expect(Object.keys(light).length).toBeGreaterThan(5)
    expect(dark['color-bg']).not.toBe(light['color-bg'])
  })

  it('fails loudly for a missing token', () => {
    expect(() => ratio({}, ['a', 'b'])).toThrow('Missing token')
  })
})

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { a11yProblems, isKnown, tableProblems } from '../../tests/a11yGuard.ts'

function mount(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  return host
}

describe('a11yProblems', () => {
  it('reports a button with no name', async () => {
    const host = mount('<button></button>')
    const problems = await a11yProblems(host)
    host.remove()
    expect(problems.map((p) => p.rule)).toContain('button-name')
  })

  it('reports an image with no alt text', async () => {
    const host = mount('<img src="x.png">')
    const problems = await a11yProblems(host)
    host.remove()
    expect(problems.map((p) => p.rule)).toContain('image-alt')
  })

  it('accepts a named button and a labelled input', async () => {
    const { container } = render(
      <>
        <button type="button">Save</button>
        <label>
          Name
          <input type="text" />
        </label>
      </>,
    )
    expect(await a11yProblems(container)).toEqual([])
  })
})

describe('tableProblems', () => {
  it('reports a table with no name and a head with no scope', () => {
    const host = mount('<table><tr><th>Name</th></tr><tr><td>A</td></tr></table>')
    const rules = tableProblems(host).map((p) => p.rule)
    host.remove()
    expect(rules).toEqual(['table-name', 'th-scope'])
  })

  it('accepts a table with a caption and scoped heads', () => {
    const host = mount(
      '<table><caption>Names</caption><tr><th scope="col">Name</th></tr><tr><td>A</td></tr></table>',
    )
    const problems = tableProblems(host)
    host.remove()
    expect(problems).toEqual([])
  })

  it('skips a table that is hidden from assistive technology', () => {
    const host = mount('<table aria-hidden="true"><tr><th>Name</th></tr></table>')
    const problems = tableProblems(host)
    host.remove()
    expect(problems).toEqual([])
  })
})

describe('isKnown', () => {
  const known = [{ file: 'Panel.test.tsx', rule: 'label', reason: 'fixture', until: '2027-01-01' }]

  it('skips a known problem before the expiry day', () => {
    expect(isKnown(known, 'src/Panel.test.tsx', 'label', '2027-01-01')).toBe(true)
  })

  it('reports a known problem after the expiry day', () => {
    expect(isKnown(known, 'src/Panel.test.tsx', 'label', '2027-01-02')).toBe(false)
  })

  it('reports a problem of another file or rule', () => {
    expect(isKnown(known, 'src/Other.test.tsx', 'label', '2026-12-04')).toBe(false)
    expect(isKnown(known, 'src/Panel.test.tsx', 'button-name', '2026-12-04')).toBe(false)
  })
})

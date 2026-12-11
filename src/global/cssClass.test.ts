import { describe, expect, it } from 'vitest'
import { cssClass } from './cssClass.ts'

describe('cssClass', () => {
  it('returns the class name of the module', () => {
    expect(cssClass({ button: 'b_1' }, 'button')).toBe('b_1')
  })

  it('throws for a class that the module lacks', () => {
    expect(() => cssClass({}, 'button')).toThrow('css-class-missing')
  })
})

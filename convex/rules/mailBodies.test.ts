import { describe, expect, it } from 'vitest'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { planBodies, snippetOf } from './mailBodies'

const big = 'x'.repeat(MAIL_LIMITS.inlineBodyBytes)

describe('planBodies', () => {
  it('keeps small bodies inline', () => {
    expect(planBodies('hi', '<p>hi</p>')).toEqual({
      inlineText: 'hi',
      inlineHtml: '<p>hi</p>',
      fileText: undefined,
      fileHtml: undefined,
    })
  })

  it('keeps a body of exactly the limit inline', () => {
    expect(planBodies(big, undefined).inlineText).toBe(big)
  })

  it('moves the larger html to a file and keeps the text inline', () => {
    const plan = planBodies('short', `${big}y`)
    expect(plan.inlineText).toBe('short')
    expect(plan.fileHtml).toBe(`${big}y`)
    expect(plan.inlineHtml).toBeUndefined()
  })

  it('moves the larger text to a file and keeps the html inline', () => {
    const plan = planBodies(`${big}y`, '<p>short</p>')
    expect(plan.fileText).toBe(`${big}y`)
    expect(plan.inlineHtml).toBe('<p>short</p>')
    expect(plan.inlineText).toBeUndefined()
  })

  it('moves both to files when both are too big', () => {
    const plan = planBodies(`${big}a`, `${big}b`)
    expect(plan.fileText).toBe(`${big}a`)
    expect(plan.fileHtml).toBe(`${big}b`)
    expect(plan.inlineText).toBeUndefined()
    expect(plan.inlineHtml).toBeUndefined()
  })

  it('counts bytes of multibyte text', () => {
    const wide = 'é'.repeat(MAIL_LIMITS.inlineBodyBytes / 2 + 1)
    expect(planBodies(wide, undefined).fileText).toBe(wide)
  })

  it('handles no body', () => {
    expect(planBodies(undefined, undefined).inlineText).toBeUndefined()
  })
})

describe('snippetOf', () => {
  it('flattens space and cuts to the limit', () => {
    expect(snippetOf('  a \n\n b  ')).toBe('a b')
    expect(snippetOf('y'.repeat(1000))).toHaveLength(MAIL_LIMITS.snippetChars)
    expect(snippetOf(undefined)).toBe('')
  })
})

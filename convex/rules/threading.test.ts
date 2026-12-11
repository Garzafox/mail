import { describe, expect, it } from 'vitest'
import { messageIdOf, type MessageId } from '../lib/brand'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { lookupOrder, newThreadId, normalizeSubject, parseReferences } from './threading'

function id(text: string): MessageId {
  const parsed = messageIdOf(text)
  if (parsed === null) throw new Error('bad fixture')
  return parsed
}

describe('parseReferences', () => {
  it('reads angle-bracket ids in order and drops duplicates', () => {
    expect(parseReferences('<a@example.test> <b@example.test>\n <a@example.test>')).toEqual([
      'a@example.test',
      'b@example.test',
    ])
  })

  it('returns nothing for a missing header and skips junk', () => {
    expect(parseReferences(undefined)).toEqual([])
    expect(parseReferences('<>')).toEqual([])
  })

  it('keeps the newest ids when the list is too long', () => {
    const many = Array.from(
      { length: MAIL_LIMITS.referencesPerMessage + 10 },
      (_, i) => `<m${i}@example.test>`,
    )
    const parsed = parseReferences(many.join(' '))
    expect(parsed).toHaveLength(MAIL_LIMITS.referencesPerMessage)
    expect(parsed.at(-1)).toBe(`m${MAIL_LIMITS.referencesPerMessage + 9}@example.test`)
  })
})

describe('lookupOrder', () => {
  it('puts In-Reply-To first and then the references, newest first', () => {
    expect(lookupOrder(id('c@example.test'), [id('a@example.test'), id('b@example.test')])).toEqual(
      ['c@example.test', 'b@example.test', 'a@example.test'],
    )
  })

  it('drops duplicates and tolerates a missing In-Reply-To', () => {
    expect(lookupOrder(undefined, [id('a@example.test'), id('a@example.test')])).toEqual([
      'a@example.test',
    ])
    expect(lookupOrder(id('a@example.test'), [id('a@example.test')])).toEqual(['a@example.test'])
  })
})

describe('newThreadId and normalizeSubject', () => {
  it('uses the root message id as the thread id', () => {
    expect(newThreadId(id('root@example.test'))).toBe('root@example.test')
  })

  it('strips reply and forward prefixes', () => {
    expect(normalizeSubject('Re: RE: Fwd: Plan')).toBe('Plan')
    expect(normalizeSubject('Replanning')).toBe('Replanning')
  })
})

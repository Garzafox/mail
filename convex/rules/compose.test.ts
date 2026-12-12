import { describe, expect, it } from 'vitest'
import { emailOf, type Email } from '../lib/brand'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { msgId } from '../mailFixtures'
import {
  checkAttachmentSizes,
  checkBody,
  checkSendKey,
  cleanFileName,
  cleanSubject,
  dedupeRecipients,
  outgoingMessageId,
  parseRecipients,
  replyDraft,
  replyReferences,
  replyRecipients,
  replySubject,
  type ParentMessage,
} from './compose'

function mail(text: string): Email {
  const email = emailOf(`${text}@example.test`)
  if (email === null) throw new Error('bad fixture')
  return email
}

const ME = mail('me')
const LOGIN = mail('login')
const SELF = [ME, LOGIN]
const ALICE = mail('alice')
const BOB = mail('bob')
const CAROL = mail('carol')

function parent(extra: Partial<ParentMessage> = {}): ParentMessage {
  return {
    messageId: msgId('p'),
    from: ALICE,
    to: [ME, BOB],
    cc: [CAROL, ME],
    subject: 'Plans',
    references: [msgId('root')],
    ...extra,
  }
}

const many = (n: number) => Array.from({ length: n }, (_, i) => `r${i}@example.test`)

describe('parseRecipients', () => {
  it('normalizes and dedupes inside and across fields, to before cc before bcc', () => {
    const result = parseRecipients({
      to: [' Alice@Example.TEST ', 'alice@example.test'],
      cc: ['alice@example.test', 'bob@example.test'],
      bcc: ['bob@example.test', 'carol@example.test'],
    })
    expect(result).toEqual({ ok: true, value: { to: [ALICE], cc: [BOB], bcc: [CAROL] } })
  })

  it('refuses an invalid address and names the field', () => {
    expect(parseRecipients({ to: [], cc: ['nope'], bcc: [] })).toEqual({
      ok: false,
      problem: { code: 'INVALID_ADDRESS', field: 'cc' },
    })
  })

  it('refuses a mail without recipients', () => {
    expect(parseRecipients({ to: [], cc: [], bcc: [] })).toEqual({
      ok: false,
      problem: { code: 'NO_RECIPIENTS' },
    })
  })

  it('accepts 50 recipients in a field and refuses 51', () => {
    const limit = MAIL_LIMITS.recipientsPerField
    expect(parseRecipients({ to: many(limit), cc: [], bcc: [] }).ok).toBe(true)
    expect(parseRecipients({ to: [], cc: [], bcc: many(limit + 1) })).toEqual({
      ok: false,
      problem: { code: 'TOO_MANY_RECIPIENTS', field: 'bcc' },
    })
  })
})

describe('dedupeRecipients', () => {
  it('drops the given addresses', () => {
    expect(dedupeRecipients({ to: [ME, ALICE], cc: [LOGIN], bcc: [] }, SELF)).toEqual({
      to: [ALICE],
      cc: [],
      bcc: [],
    })
  })
})

describe('subject, body, file names and send key', () => {
  it('flattens line breaks in the subject and limits its length', () => {
    expect(cleanSubject(' a\r\nBcc: x ')).toEqual({ ok: true, value: 'a Bcc: x' })
    expect(cleanSubject('x'.repeat(MAIL_LIMITS.subjectChars + 1)).ok).toBe(false)
  })

  it('limits the body bytes', () => {
    expect(checkBody('x'.repeat(MAIL_LIMITS.outgoingBodyBytes)).ok).toBe(true)
    expect(checkBody('x'.repeat(MAIL_LIMITS.outgoingBodyBytes + 1))).toEqual({
      ok: false,
      problem: { code: 'BODY_TOO_BIG' },
    })
  })

  it('replaces path and control characters in a file name', () => {
    expect(cleanFileName('../a\\b"\u0000c\u007f.txt')).toEqual({
      ok: true,
      value: '.._a_b__c_.txt',
    })
    expect(cleanFileName('   ').ok).toBe(false)
    expect(cleanFileName('x'.repeat(MAIL_LIMITS.fileNameChars + 1)).ok).toBe(false)
  })

  it('accepts only a plain send key of 8 to 64 characters', () => {
    expect(checkSendKey('abcd-1234').ok).toBe(true)
    expect(checkSendKey('short').ok).toBe(false)
    expect(checkSendKey('has space 1234').ok).toBe(false)
    expect(checkSendKey('x'.repeat(65)).ok).toBe(false)
  })
})

describe('checkAttachmentSizes', () => {
  it('accepts 20 MiB in total and refuses one byte more', () => {
    const half = MAIL_LIMITS.outgoingAttachmentBytes / 2
    expect(checkAttachmentSizes([half, half])).toEqual({
      ok: true,
      value: MAIL_LIMITS.outgoingAttachmentBytes,
    })
    expect(checkAttachmentSizes([half, half + 1])).toEqual({
      ok: false,
      problem: { code: 'ATTACHMENTS_TOO_BIG' },
    })
  })

  it('refuses more than 20 files and a negative size', () => {
    expect(checkAttachmentSizes(Array.from({ length: 21 }, () => 1)).ok).toBe(false)
    expect(checkAttachmentSizes([-1]).ok).toBe(false)
  })
})

describe('reply threading', () => {
  it('adds Re: once', () => {
    expect(replySubject('Plans')).toBe('Re: Plans')
    expect(replySubject('RE: Plans')).toBe('RE: Plans')
    expect(replySubject('re:Plans\r\n')).toBe('re:Plans')
  })

  it('sets References to the parent references plus the parent id', () => {
    expect(replyReferences(parent())).toEqual([msgId('root'), msgId('p')])
    expect(replyReferences(parent({ references: [msgId('root'), msgId('p')] }))).toEqual([
      msgId('root'),
      msgId('p'),
    ])
  })

  it('keeps the first id and the newest ids when the chain is too long', () => {
    const chain = Array.from({ length: 60 }, (_, i) => msgId(`r${i}`))
    const refs = replyReferences(parent({ references: chain }))
    expect(refs).toHaveLength(MAIL_LIMITS.referencesPerMessage)
    expect(refs[0]).toBe(msgId('r0'))
    expect(refs.at(-1)).toBe(msgId('p'))
    expect(refs.at(-2)).toBe(msgId('r59'))
  })

  it('builds the full reply draft', () => {
    expect(replyDraft(parent(), 'reply', SELF)).toEqual({
      recipients: { to: [ALICE], cc: [], bcc: [] },
      subject: 'Re: Plans',
      inReplyTo: msgId('p'),
      references: [msgId('root'), msgId('p')],
    })
  })
})

describe('replyRecipients', () => {
  it('reply goes to the sender only', () => {
    expect(replyRecipients(parent(), 'reply', SELF)).toEqual({ to: [ALICE], cc: [], bcc: [] })
  })

  it('reply all keeps sender and recipients, without the own addresses', () => {
    expect(replyRecipients(parent(), 'replyAll', SELF)).toEqual({
      to: [ALICE, BOB],
      cc: [CAROL],
      bcc: [],
    })
  })

  it('reply all removes an address that is in both to and cc', () => {
    const p = parent({ to: [BOB], cc: [BOB, ALICE] })
    expect(replyRecipients(p, 'replyAll', SELF)).toEqual({ to: [ALICE, BOB], cc: [], bcc: [] })
  })

  it('reply to an own sent message goes to its recipients, never to the own address', () => {
    const own = parent({ from: ME, to: [BOB, LOGIN], cc: [CAROL] })
    expect(replyRecipients(own, 'reply', SELF)).toEqual({ to: [BOB], cc: [], bcc: [] })
    expect(replyRecipients(own, 'replyAll', SELF)).toEqual({ to: [BOB], cc: [CAROL], bcc: [] })
  })

  it('matches the own address after normalization', () => {
    const p = parent({ to: [ME], cc: [] })
    const result = replyRecipients(p, 'replyAll', SELF)
    expect(result.to).toEqual([ALICE])
  })

  it('caps each field at the recipient limit', () => {
    const crowd = many(80)
      .map((text) => emailOf(text))
      .filter((e) => e !== null)
    const result = replyRecipients(parent({ to: crowd, cc: crowd }), 'replyAll', SELF)
    expect(result.to).toHaveLength(MAIL_LIMITS.recipientsPerField)
    expect(result.cc).toEqual([])
  })
})

describe('outgoingMessageId', () => {
  it('uses the domain of the sender address', () => {
    expect(outgoingMessageId(ME, 'abc')).toBe('abc@example.test')
  })
})

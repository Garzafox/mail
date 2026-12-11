import { describe, expect, it } from 'vitest'
import { resendEmailIdOf, type ResendEmailId } from '../lib/brand'
import { MAIL_LIMITS } from '../lib/mailLimits'
import { attachmentList, receivedEmail } from '../inboundFixtures'
import {
  UNKNOWN_SENDER,
  addressesOf,
  angleIds,
  headerValue,
  inboundFields,
  parseAddress,
  parseAttachmentList,
  parseReceivedEmail,
  parseReceivedIds,
  parseWebhookEvent,
  type ReceivedEmail,
} from './resendPayload'

const ID: ResendEmailId = resendEmailIdOf('em_1') ?? fail()

function fail(): never {
  throw new Error('bad fixture')
}

function email(extra: Record<string, unknown> = {}): ReceivedEmail {
  return parseReceivedEmail(receivedEmail(extra)) ?? fail()
}

describe('parseWebhookEvent', () => {
  it('reads an email.received event', () => {
    expect(parseWebhookEvent({ type: 'email.received', data: { email_id: 'em_1' } })).toEqual({
      kind: 'received',
      type: 'email.received',
      emailId: 'em_1',
    })
  })

  it('returns other event types without reading data', () => {
    expect(parseWebhookEvent({ type: 'email.delivery_delayed', data: {} })).toEqual({
      kind: 'other',
      type: 'email.delivery_delayed',
    })
  })

  it('reads a delivery event with the message tag as a list or as a record', () => {
    for (const tags of [[{ name: 'message', value: 'doc1' }], { message: 'doc1' }]) {
      expect(
        parseWebhookEvent({ type: 'email.delivered', data: { email_id: 'em_1', tags } }),
      ).toEqual({ kind: 'delivery', type: 'email.delivered', emailId: 'em_1', messageTag: 'doc1' })
    }
  })

  it('reads a delivery event without a usable message tag', () => {
    for (const tags of [undefined, 'text', { message: 7 }, { message: 'x'.repeat(65) }, []]) {
      expect(
        parseWebhookEvent({ type: 'email.bounced', data: { email_id: 'em_1', tags } }),
      ).toEqual({ kind: 'delivery', type: 'email.bounced', emailId: 'em_1' })
    }
  })

  it('refuses a delivery event without a valid email id', () => {
    expect(parseWebhookEvent({ type: 'email.sent', data: {} })).toBeNull()
    expect(parseWebhookEvent({ type: 'email.sent', data: { email_id: '' } })).toBeNull()
  })

  it.each([
    null,
    'text',
    {},
    { type: '', data: {} },
    { type: 'x'.repeat(101), data: {} },
    { type: 'email.received' },
    { type: 'email.received', data: {} },
    { type: 'email.received', data: { email_id: 'has space' } },
    { type: 'email.received', data: { email_id: 42 } },
  ])('refuses a bad event %#', (value) => {
    expect(parseWebhookEvent(value)).toBeNull()
  })
})

describe('parseReceivedEmail and lists', () => {
  it('refuses a response without the required fields', () => {
    expect(parseReceivedEmail({ id: 'x' })).toBeNull()
    expect(parseReceivedEmail(receivedEmail({ attachments: [{ id: 'a', size: -1 }] }))).toBeNull()
  })

  it('reads an attachment list and refuses a link that is not https', () => {
    expect(parseAttachmentList(attachmentList())).toHaveLength(1)
    const plain = attachmentList()
    const [first] = plain.data
    if (first === undefined) fail()
    first.download_url = 'http://cdn.example.test/a'
    expect(parseAttachmentList(plain)).toBeNull()
    expect(parseAttachmentList({})).toBeNull()
  })

  it('reads received ids and drops bad ones', () => {
    expect(parseReceivedIds({ data: [{ id: 'em_1' }, { id: 'bad id' }] })).toEqual(['em_1'])
    expect(parseReceivedIds({ data: 'x' })).toBeNull()
  })
})

describe('headers and addresses', () => {
  it('reads a header without case and from an array', () => {
    expect(headerValue({ 'Message-ID': '<a@x.test>' }, 'message-id')).toBe('<a@x.test>')
    expect(headerValue({ references: [1, '<b@x.test>'] }, 'references')).toBe('<b@x.test>')
    expect(headerValue({ references: 5 }, 'references')).toBeUndefined()
    expect(headerValue(null, 'references')).toBeUndefined()
    expect(headerValue(undefined, 'references')).toBeUndefined()
  })

  it('finds each id in angle brackets', () => {
    expect(angleIds('<a@x.test> <b@x.test>\r\n <c@x.test>')).toEqual([
      'a@x.test',
      'b@x.test',
      'c@x.test',
    ])
    expect(angleIds(undefined)).toEqual([])
    expect(angleIds('no brackets')).toEqual([])
  })

  it('parses a named, a quoted and a bare address', () => {
    expect(parseAddress('Sender <Sender@Example.test>')).toEqual({
      email: 'sender@example.test',
      name: 'Sender',
    })
    expect(parseAddress('"Last, First" <a@example.test>')?.name).toBe('Last, First')
    expect(parseAddress('a@example.test')).toEqual({ email: 'a@example.test', name: undefined })
    expect(parseAddress('<a@example.test>')?.name).toBeUndefined()
    expect(parseAddress('not an address')).toBeNull()
    expect(parseAddress(`${'n'.repeat(300)} <a@example.test>`)?.name).toHaveLength(
      MAIL_LIMITS.displayNameChars,
    )
  })

  it('keeps valid recipients up to the limit', () => {
    const many = Array.from({ length: 60 }, (_, index) => `r${index}@example.test`)
    expect(addressesOf([...many, 'bad'])).toHaveLength(MAIL_LIMITS.recipientsPerField)
    expect(addressesOf(['bad', 'ok@example.test'])).toEqual(['ok@example.test'])
    expect(addressesOf(null)).toEqual([])
  })
})

describe('inboundFields', () => {
  it('maps a received email to message fields', () => {
    const fields = inboundFields(email(), ID)
    expect(fields).toMatchObject({
      messageId: 'fixture-1@example.test',
      from: 'sender@example.test',
      fromName: 'Sender',
      to: ['owner@example.test'],
      subject: 'Fixture subject line',
      resendEmailId: 'em_1',
      references: [],
      skippedAttachments: 0,
    })
    expect(fields.attachments).toEqual([
      {
        fileName: 'notes.txt',
        contentType: 'text/plain',
        size: 5,
        resendAttachmentId: 'att_fixture_1',
      },
    ])
  })

  it('takes the Message-ID from the header when the field is missing', () => {
    const fields = inboundFields(email({ message_id: null }), ID)
    expect(fields.messageId).toBe('fixture-1@example.test')
  })

  it('builds a Message-ID from the Resend email id when the mail has none', () => {
    const fields = inboundFields(email({ message_id: null, headers: null }), ID)
    expect(fields.messageId).toBe('em_1@resend.invalid')
  })

  it('reads In-Reply-To and keeps the newest references', () => {
    const refs = Array.from({ length: 60 }, (_, index) => `<r${index}@x.test>`).join(' ')
    const fields = inboundFields(
      email({ headers: { 'In-Reply-To': '<p@x.test>', References: refs } }),
      ID,
    )
    expect(fields.inReplyTo).toBe('p@x.test')
    expect(fields.references).toHaveLength(MAIL_LIMITS.referencesPerMessage)
    expect(fields.references.at(-1)).toBe('r59@x.test')
  })

  it('uses a fixed sender when the from address is not valid', () => {
    const fields = inboundFields(email({ from: 'garbage', subject: null }), ID)
    expect(fields.from).toBe(UNKNOWN_SENDER)
    expect(fields.fromName).toBeUndefined()
    expect(fields.subject).toBe('')
  })

  it('cuts long text fields to the limits', () => {
    const long = email({
      subject: 's'.repeat(2000),
      attachments: [
        { id: 'a', filename: null, content_type: null, content_id: 'c'.repeat(300), size: 1 },
        { id: 'b', filename: 'f'.repeat(300), content_type: 't'.repeat(300), size: 1 },
      ],
    })
    const fields = inboundFields(long, ID)
    expect(fields.subject).toHaveLength(MAIL_LIMITS.subjectChars)
    expect(fields.attachments[0]).toMatchObject({
      fileName: 'attachment',
      contentType: 'application/octet-stream',
    })
    expect(fields.attachments[0]?.contentId).toHaveLength(MAIL_LIMITS.contentIdChars)
    expect(fields.attachments[1]?.fileName).toHaveLength(MAIL_LIMITS.fileNameChars)
    expect(fields.attachments[1]?.contentType).toHaveLength(MAIL_LIMITS.contentTypeChars)
  })

  it('skips attachments that are too big or over the count limit', () => {
    const metas = Array.from({ length: 25 }, (_, index) => ({ id: `a${index}`, size: 1 }))
    const fields = inboundFields(
      email({ attachments: [{ id: 'huge', size: MAIL_LIMITS.attachmentBytes + 1 }, ...metas] }),
      ID,
    )
    expect(fields.attachments).toHaveLength(MAIL_LIMITS.attachmentsPerMessage)
    expect(fields.attachments.some((item) => item.resendAttachmentId === 'huge')).toBe(false)
    expect(fields.skippedAttachments).toBe(6)
    expect(inboundFields(email({ attachments: null }), ID).attachments).toEqual([])
  })
})

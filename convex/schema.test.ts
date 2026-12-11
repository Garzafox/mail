import { describe, expect, it } from 'vitest'
import schema from './schema'

type IndexList = { indexDescriptor: string; fields: string[] }[]

function indexesOf(table: keyof typeof schema.tables): Record<string, string[]> {
  const list: IndexList = schema.tables[table][' indexes']()
  return Object.fromEntries(list.map((i) => [i.indexDescriptor, i.fields]))
}

describe('the mail schema indexes', () => {
  it('serves the inbox list and the thread view from indexes', () => {
    expect(indexesOf('messages')).toMatchObject({
      by_folder_sort: ['folder', 'sortAt'],
      by_thread_sort: ['threadId', 'sortAt'],
      by_message_id: ['messageId'],
      by_folder_trashed: ['folder', 'trashedAt'],
      by_resend_email_id: ['resendEmailId'],
    })
  })

  it('finds a thread, its attachments and a webhook event by key', () => {
    expect(indexesOf('threads')).toMatchObject({
      by_thread_id: ['threadId'],
      by_last_message: ['lastMessageAt'],
    })
    expect(indexesOf('attachments')).toMatchObject({
      by_message: ['messageDocId'],
      by_resend_attachment: ['resendAttachmentId'],
    })
    expect(indexesOf('webhookLog')).toMatchObject({
      by_svix_id: ['svixId'],
      by_received: ['receivedAt'],
    })
  })
})

import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'
import { vEmail, vMessageId, vResendEmailId, vSvixId, vThreadId } from './lib/brand'

export const vFolder = v.union(
  v.literal('inbox'),
  v.literal('sent'),
  v.literal('archive'),
  v.literal('trash'),
)

export const vDirection = v.union(v.literal('inbound'), v.literal('outbound'))

export const vDeliveryStatus = v.union(
  v.literal('queued'),
  v.literal('sent'),
  v.literal('delivered'),
  v.literal('bounced'),
  v.literal('complained'),
  v.literal('failed'),
)

export const vAttachmentStatus = v.union(
  v.literal('pending'),
  v.literal('stored'),
  v.literal('failed'),
)

export const vWebhookStatus = v.union(
  v.literal('received'),
  v.literal('processed'),
  v.literal('failed'),
)

export default defineSchema({
  greetings: defineTable({ message: v.string() }),

  threads: defineTable({
    threadId: vThreadId,
    subject: v.string(),
    lastMessageAt: v.number(),
    messageCount: v.number(),
    unreadCount: v.number(),
  })
    .index('by_thread_id', ['threadId'])
    .index('by_last_message', ['lastMessageAt']),

  messages: defineTable({
    messageId: vMessageId,
    threadId: vThreadId,
    direction: vDirection,
    folder: vFolder,
    from: vEmail,
    fromName: v.optional(v.string()),
    to: v.array(vEmail),
    cc: v.array(vEmail),
    bcc: v.array(vEmail),
    subject: v.string(),
    snippet: v.string(),
    bodyText: v.optional(v.string()),
    bodyHtml: v.optional(v.string()),
    bodyTextFile: v.optional(v.id('_storage')),
    bodyHtmlFile: v.optional(v.id('_storage')),
    inReplyTo: v.optional(vMessageId),
    references: v.array(vMessageId),
    sortAt: v.number(),
    isRead: v.boolean(),
    trashedAt: v.optional(v.number()),
    attachmentCount: v.number(),
    resendEmailId: v.optional(vResendEmailId),
    deliveryStatus: v.optional(vDeliveryStatus),
    deliveryError: v.optional(v.string()),
    sendKey: v.optional(v.string()),
  })
    .index('by_message_id', ['messageId'])
    .index('by_thread_sort', ['threadId', 'sortAt'])
    .index('by_folder_sort', ['folder', 'sortAt'])
    .index('by_folder_trashed', ['folder', 'trashedAt'])
    .index('by_resend_email_id', ['resendEmailId'])
    .index('by_send_key', ['sendKey'])
    .index('by_body_text_file', ['bodyTextFile'])
    .index('by_body_html_file', ['bodyHtmlFile']),

  attachments: defineTable({
    messageDocId: v.id('messages'),
    fileName: v.string(),
    contentType: v.string(),
    size: v.number(),
    contentId: v.optional(v.string()),
    resendAttachmentId: v.optional(v.string()),
    status: vAttachmentStatus,
    storageId: v.optional(v.id('_storage')),
  })
    .index('by_message', ['messageDocId'])
    .index('by_resend_attachment', ['resendAttachmentId'])
    .index('by_storage', ['storageId']),

  webhookLog: defineTable({
    svixId: vSvixId,
    eventType: v.string(),
    receivedAt: v.number(),
    status: vWebhookStatus,
    resendEmailId: v.optional(vResendEmailId),
    messageDocId: v.optional(v.id('messages')),
    errorCode: v.optional(v.string()),
  })
    .index('by_svix_id', ['svixId'])
    .index('by_received', ['receivedAt']),
  authRateLimits: defineTable({
    bucket: v.string(),
    count: v.number(),
    windowStart: v.number(),
  }).index('by_bucket', ['bucket']),
  sendLimits: defineTable({
    bucket: v.string(),
    count: v.number(),
    windowStart: v.number(),
  }).index('by_bucket', ['bucket']),
})

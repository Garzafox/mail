export type PiiCategory = 'identity' | 'contact' | 'content' | 'identifier' | 'sensitive'

export type Erasure = 'delete' | 'anonymize' | { retain: string }

export type InventoryEntry =
  { pii: false } | { pii: true; category: PiiCategory; retention: string; erasure: Erasure }

export type Inventory = Record<string, InventoryEntry>

export const PERSONAL_DATA = {
  'greetings.message': { pii: false },
  'threads.threadId': { pii: false },
  'threads.lastMessageAt': { pii: false },
  'threads.messageCount': { pii: false },
  'threads.unreadCount': { pii: false },
  'threads.subject': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.messageId': {
    pii: true,
    category: 'identifier',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.threadId': {
    pii: true,
    category: 'identifier',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.inReplyTo': {
    pii: true,
    category: 'identifier',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.references[]': {
    pii: true,
    category: 'identifier',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.direction': { pii: false },
  'messages.folder': { pii: false },
  'messages.sortAt': { pii: false },
  'messages.isRead': { pii: false },
  'messages.trashedAt': { pii: false },
  'messages.attachmentCount': { pii: false },
  'messages.deliveryStatus': { pii: false },
  'messages.deliveryError': { pii: false },
  'messages.sendKey': { pii: false },
  'messages.from': {
    pii: true,
    category: 'contact',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.to[]': {
    pii: true,
    category: 'contact',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.cc[]': {
    pii: true,
    category: 'contact',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.bcc[]': {
    pii: true,
    category: 'contact',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.fromName': {
    pii: true,
    category: 'identity',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.subject': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.snippet': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.bodyText': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.bodyHtml': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.bodyTextFile': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.bodyHtmlFile': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'messages.resendEmailId': {
    pii: true,
    category: 'identifier',
    retention: 'until the owner deletes the message; trash is emptied after 30 days',
    erasure: 'delete',
  },
  'attachments.messageDocId': { pii: false },
  'attachments.size': { pii: false },
  'attachments.status': { pii: false },
  'attachments.contentId': { pii: false },
  'attachments.resendAttachmentId': { pii: false },
  'attachments.fileName': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message',
    erasure: 'delete',
  },
  'attachments.contentType': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message',
    erasure: 'delete',
  },
  'attachments.storageId': {
    pii: true,
    category: 'content',
    retention: 'until the owner deletes the message',
    erasure: 'delete',
  },
  'webhookLog.eventType': { pii: false },
  'webhookLog.receivedAt': { pii: false },
  'webhookLog.status': { pii: false },
  'webhookLog.errorCode': { pii: false },
  'webhookLog.messageDocId': { pii: false },
  'webhookLog.svixId': {
    pii: true,
    category: 'identifier',
    retention: '30 days, then the cleanup job deletes the row',
    erasure: 'delete',
  },
  'webhookLog.resendEmailId': {
    pii: true,
    category: 'identifier',
    retention: '30 days, then the cleanup job deletes the row',
    erasure: 'delete',
  },
  'authRateLimits.bucket': { pii: false },
  'authRateLimits.count': { pii: false },
  'authRateLimits.windowStart': { pii: false },
  'sendLimits.bucket': { pii: false },
  'sendLimits.count': { pii: false },
  'sendLimits.windowStart': { pii: false },
} as const satisfies Inventory

export type InventoryProblems = { unclassified: string[]; stale: string[] }

export function inventoryProblems(
  fields: readonly string[],
  inventory: Inventory,
): InventoryProblems {
  const known = new Set(fields)
  return {
    unclassified: fields.filter((field) => !Object.hasOwn(inventory, field)),
    stale: Object.keys(inventory).filter((key) => !known.has(key)),
  }
}

export function incompleteEntries(inventory: Inventory): string[] {
  return Object.entries(inventory)
    .filter(
      ([, entry]) =>
        entry.pii &&
        (entry.retention.trim() === '' ||
          (typeof entry.erasure === 'object' && entry.erasure.retain.trim() === '')),
    )
    .map(([key]) => key)
}

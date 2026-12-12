export const MAIL_LIMITS = {
  inlineBodyBytes: 500_000,
  subjectChars: 998,
  snippetChars: 200,
  displayNameChars: 200,
  recipientsPerField: 50,
  referencesPerMessage: 50,
  attachmentsPerMessage: 20,
  attachmentBytes: 20 * 1024 * 1024,
  fileNameChars: 255,
  contentTypeChars: 255,
  contentIdChars: 255,
  eventTypeChars: 100,
  messageTagChars: 64,
  errorCodeChars: 64,
  listPage: 50,
  bulkThreads: 50,
  unreadScan: 200,
  threadMessages: 200,
  webhookLogRetentionDays: 30,
  trashRetentionDays: 30,
  webhookBodyBytes: 256 * 1024,
  webhookToleranceSeconds: 5 * 60,
  webhookClaimsPerMinute: 120,
  attachmentCopyAttempts: 5,
  attachmentRetryBaseMs: 60 * 1000,
  reconcilePage: 100,
  outgoingAttachmentBytes: 20 * 1024 * 1024,
  outgoingBodyBytes: 500_000,
  healthWebhookRows: 200,
  healthSentRows: 50,
  sendsPerDay: 100,
  sendsPerMinute: 10,
  uploadsPerMinute: 30,
  sendKeyChars: 64,
  sendAttempts: 5,
  sendRetryBaseMs: 30 * 1000,
} as const

export type MailLimits = typeof MAIL_LIMITS

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length
}

export function clampPage(requested: number): number {
  if (!Number.isFinite(requested)) return MAIL_LIMITS.listPage
  return Math.max(1, Math.min(Math.floor(requested), MAIL_LIMITS.listPage))
}

export function within(text: string, max: number): boolean {
  return text.length <= max
}

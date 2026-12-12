import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalQuery, type MutationCtx } from './_generated/server'
import { newThreadId } from './rules/threading'
import { authedMutation, authedQuery } from './lib/functions'
import type { Email, ThreadId } from './lib/brand'
import { convexEnv, type ConvexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { nowMs } from './lib/time'
import { withWideEvent, type EventBuilder } from './lib/wideEvent'
import { snippetOf } from './rules/mailBodies'
import {
  checkAttachmentSizes,
  checkBody,
  checkSendKey,
  cleanFileName,
  cleanSubject,
  outgoingMessageId,
  parseRecipients,
  replyDraft as draftOf,
  type ComposeProblem,
  type Parsed,
} from './rules/compose'
import { checkedContentType } from './rules/uploadType'
import { consumeMinute, consumeSend, SEND_BUCKETS } from './rules/sendQuota'
import { MAIL_LIMITS } from './lib/mailLimits'
import { insertAttachment } from './writes/attachments'
import { insertMessage } from './writes/messages'
import { readSendLimit, saveSendLimit } from './writes/sendLimits'
import { touchThread } from './writes/threads'
import { normalizeSubject } from './rules/threading'

export const vReplyMode = v.union(v.literal('reply'), v.literal('replyAll'))

const vOutgoingFile = v.object({ storageId: v.id('_storage'), fileName: v.string() })

function fail(code: string, extra: Record<string, unknown> = {}): never {
  throw new ConvexError({ code, ...extra })
}

function must<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) {
    const problem: ComposeProblem = parsed.problem
    fail(problem.code, 'field' in problem ? { field: problem.field } : {})
  }
  return parsed.value
}

export function selfAddresses(env: ConvexEnv): Email[] {
  return [env.mailFrom, env.allowedEmail].filter((email) => email !== undefined)
}

function sendFlag(env: ConvexEnv, event: EventBuilder): boolean {
  const flag = resolveFlag('mail.send', env.flags)
  event.add({ flag_value: flag.value, flag_source: flag.source })
  return flag.value
}

export const replyDraft = authedQuery({
  args: { messageDocId: v.id('messages'), mode: vReplyMode },
  handler: async (ctx, args) => {
    const parent = await ctx.db.get(args.messageDocId)
    if (parent === null) return null
    return draftOf(parent, args.mode, selfAddresses(convexEnv()))
  },
})

export const sendStatus = authedQuery({
  args: { messageDocId: v.id('messages') },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageDocId)
    if (message?.direction !== 'outbound') return null
    return {
      deliveryStatus: message.deliveryStatus ?? 'queued',
      deliveryError: message.deliveryError ?? null,
      threadId: message.threadId,
    }
  },
})

export const generateUploadUrl = authedMutation({
  args: {},
  returns: v.string(),
  handler: (ctx) =>
    withWideEvent({ kind: 'mutation', name: 'compose:generateUploadUrl' }, async (event) => {
      const row = await readSendLimit(ctx, SEND_BUCKETS.upload)
      const decision = consumeMinute(row, nowMs(), MAIL_LIMITS.uploadsPerMinute)
      event.add({ allowed: decision.allowed })
      if (!decision.allowed) fail('RATE_LIMIT', { retryAfter: decision.retryAfter })
      await saveSendLimit(ctx, SEND_BUCKETS.upload, decision.next)
      return ctx.storage.generateUploadUrl()
    }),
})

type CheckedFile = {
  storageId: Id<'_storage'>
  fileName: string
  contentType: string
  size: number
}

async function checkFiles(
  ctx: MutationCtx,
  files: readonly { storageId: Id<'_storage'>; fileName: string }[],
): Promise<CheckedFile[]> {
  must(checkAttachmentSizes(files.map(() => 0)))
  const checked: CheckedFile[] = []
  for (const file of files) {
    const meta = await ctx.db.system.get(file.storageId)
    if (meta === null) fail('ATTACHMENT_MISSING')
    const fileName = must(cleanFileName(file.fileName))
    checked.push({
      storageId: file.storageId,
      fileName,
      contentType: checkedContentType(fileName, meta.contentType).slice(
        0,
        MAIL_LIMITS.contentTypeChars,
      ),
      size: meta.size,
    })
  }
  must(checkAttachmentSizes(checked.map((file) => file.size)))
  return checked
}

type Threading = {
  threadId: ThreadId | null
  inReplyTo?: Doc<'messages'>['inReplyTo']
  references: Doc<'messages'>['references']
}

async function threadingOf(
  ctx: MutationCtx,
  replyTo: Id<'messages'> | undefined,
  self: readonly Email[],
): Promise<Threading> {
  if (replyTo === undefined) return { threadId: null, references: [] }
  const parent = await ctx.db.get(replyTo)
  if (parent === null) fail('PARENT_NOT_FOUND')
  const draft = draftOf(parent, 'reply', self)
  return { threadId: parent.threadId, inReplyTo: draft.inReplyTo, references: draft.references }
}

async function consumeQuota(ctx: MutationCtx, now: number): Promise<void> {
  const decision = consumeSend(
    {
      day: await readSendLimit(ctx, SEND_BUCKETS.day),
      minute: await readSendLimit(ctx, SEND_BUCKETS.minute),
    },
    now,
  )
  if (!decision.allowed) fail(decision.code, { retryAfter: decision.retryAfter })
  await saveSendLimit(ctx, SEND_BUCKETS.day, decision.day)
  await saveSendLimit(ctx, SEND_BUCKETS.minute, decision.minute)
}

const vSendArgs = v.object({
  sendKey: v.string(),
  to: v.array(v.string()),
  cc: v.array(v.string()),
  bcc: v.array(v.string()),
  subject: v.string(),
  bodyText: v.string(),
  attachments: v.array(vOutgoingFile),
  replyTo: v.optional(v.id('messages')),
})

export const send = authedMutation({
  args: vSendArgs.fields,
  returns: v.object({ messageDocId: v.id('messages'), replayed: v.boolean() }),
  handler: (ctx, args) =>
    withWideEvent({ kind: 'mutation', name: 'compose:send' }, async (event) => {
      const env = convexEnv()
      event.add({ is_reply: args.replyTo !== undefined, attachments: args.attachments.length })
      if (!sendFlag(env, event)) fail('SEND_OFF')
      if (env.mailFrom === undefined) fail('SEND_NOT_CONFIGURED')
      const sendKey = must(checkSendKey(args.sendKey))
      const known = await ctx.db
        .query('messages')
        .withIndex('by_send_key', (q) => q.eq('sendKey', sendKey))
        .first()
      if (known !== null) {
        event.add({ replayed: true })
        return { messageDocId: known._id, replayed: true }
      }
      const messageDocId = await storeOutgoing(ctx, { ...args, sendKey }, env.mailFrom, env)
      event.add({ replayed: false })
      await ctx.scheduler.runAfter(0, internal.delivery.deliver, { messageDocId, attempt: 0 })
      return { messageDocId, replayed: false }
    }),
})

type SendArgs = typeof vSendArgs.type

async function storeOutgoing(
  ctx: MutationCtx,
  args: SendArgs,
  from: Email,
  env: ConvexEnv,
): Promise<Id<'messages'>> {
  const recipients = must(parseRecipients({ to: args.to, cc: args.cc, bcc: args.bcc }))
  const subject = must(cleanSubject(args.subject))
  const bodyText = must(checkBody(args.bodyText))
  const files = await checkFiles(ctx, args.attachments)
  const threading = await threadingOf(ctx, args.replyTo, selfAddresses(env))
  const messageId = outgoingMessageId(from, crypto.randomUUID())
  if (messageId === null) fail('SEND_NOT_CONFIGURED')
  const now = nowMs()
  await consumeQuota(ctx, now)
  const threadId = threading.threadId ?? newThreadId(messageId)
  const messageDocId = await insertMessage(ctx, {
    messageId,
    threadId,
    direction: 'outbound',
    folder: 'sent',
    from,
    to: [...recipients.to],
    cc: [...recipients.cc],
    bcc: [...recipients.bcc],
    subject,
    snippet: snippetOf(bodyText),
    bodyText,
    ...(threading.inReplyTo === undefined ? {} : { inReplyTo: threading.inReplyTo }),
    references: threading.references,
    sortAt: now,
    isRead: true,
    attachmentCount: files.length,
    deliveryStatus: 'queued',
    sendKey: args.sendKey,
  })
  await touchThread(ctx, {
    threadId,
    subject: normalizeSubject(subject).slice(0, MAIL_LIMITS.subjectChars),
    sortAt: now,
    isRead: true,
  })
  for (const file of files) {
    await insertAttachment(ctx, { messageDocId, ...file, status: 'stored' })
  }
  return messageDocId
}

export const outgoing = internalQuery({
  args: { messageDocId: v.id('messages') },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageDocId)
    if (message === null) return null
    const attachments = await ctx.db
      .query('attachments')
      .withIndex('by_message', (q) => q.eq('messageDocId', message._id))
      .take(MAIL_LIMITS.attachmentsPerMessage)
    return { message, attachments }
  },
})

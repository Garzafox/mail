import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalAction, type ActionCtx } from './_generated/server'
import { svixIdOf, vResendEmailId, type ResendEmailId } from './lib/brand'
import { convexEnv, type ConvexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { MAIL_LIMITS } from './lib/mailLimits'
import {
  ResendApiError,
  downloadLimited,
  getReceivedEmail,
  listReceivedAttachments,
  listReceivedEmails,
} from './lib/resendApi'
import { msOfMoment, nowMs } from './lib/time'
import { withWideEvent, type EventBuilder } from './lib/wideEvent'
import { planBodies } from './rules/mailBodies'
import {
  inboundFields,
  parseAttachmentList,
  parseReceivedEmail,
  parseReceivedIds,
  parseWebhookEvent,
  type AttachmentDownload,
} from './rules/resendPayload'
import { verifySvix } from './rules/svixSignature'

export const WEBHOOK_PATH = '/resend/webhook'

const STATUS_TEXT: Readonly<Record<number, string>> = {
  200: 'OK',
  400: 'Bad Request',
  401: 'Unauthorized',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  500: 'Server Error',
  503: 'Service Unavailable',
}

function reply(status: number): Response {
  return new Response(STATUS_TEXT[status] ?? 'Error', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function safeEnv(): ConvexEnv | null {
  try {
    return convexEnv()
  } catch {
    return null
  }
}

function ingestOn(env: ConvexEnv, event: EventBuilder): boolean {
  const flag = resolveFlag('mail.ingest', env.flags)
  event.add({ flag_value: flag.value, flag_source: flag.source })
  return flag.value
}

export function codeOf(error: unknown): string {
  if (error instanceof ResendApiError) return error.code
  if (error instanceof ConvexError) {
    const data: unknown = error.data
    if (typeof data === 'object' && data !== null && 'code' in data) {
      return String(data.code).slice(0, MAIL_LIMITS.errorCodeChars)
    }
  }
  return 'INGEST_FAILED'
}

async function readBody(request: Request): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > MAIL_LIMITS.webhookBodyBytes) return null
  const body = new Uint8Array(await request.arrayBuffer())
  return body.length > MAIL_LIMITS.webhookBodyBytes ? null : body
}

function parseJson(body: Uint8Array): unknown {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body))
    return parsed
  } catch {
    return null
  }
}

async function acceptEvent(
  ctx: ActionCtx,
  id: string,
  body: Uint8Array,
  event: EventBuilder,
): Promise<number> {
  const parsed = parseWebhookEvent(parseJson(body))
  const svixId = svixIdOf(id)
  if (parsed === null || svixId === null) {
    event.add({ reason: 'bad_payload' })
    return 400
  }
  event.add({ event_type: parsed.type })
  if (parsed.kind === 'other') {
    event.add({ reason: 'ignored_type' })
    return 200
  }
  event.add({ resend_id: parsed.emailId })
  const claim = await ctx.runMutation(internal.ingest.claimWebhookEvent, {
    svixId,
    eventType: parsed.type,
    resendEmailId: parsed.emailId,
  })
  if (!claim.claimed) {
    event.add({ reason: claim.reason })
    return claim.reason === 'duplicate' ? 200 : 429
  }
  if (parsed.kind === 'delivery') {
    const applied = await ctx.runMutation(internal.delivery.applyDeliveryEvent, {
      eventType: parsed.type,
      resendEmailId: parsed.emailId,
      ...(parsed.messageTag === undefined ? {} : { messageTag: parsed.messageTag }),
    })
    event.add({ delivery_matched: applied.matched, delivery_changed: applied.changed })
    await ctx.runMutation(internal.ingest.finishWebhookEvent, {
      id: claim.id,
      ...(applied.matched ? {} : { errorCode: 'NO_MESSAGE' }),
    })
    return 200
  }
  await ctx.scheduler.runAfter(0, internal.inbound.processReceivedEmail, {
    emailId: parsed.emailId,
    logId: claim.id,
  })
  return 200
}

async function webhookStatus(
  ctx: ActionCtx,
  request: Request,
  event: EventBuilder,
): Promise<number> {
  const env = safeEnv()
  const secret = env?.secrets.RESEND_WEBHOOK_SECRET
  if (env === null || !secret) {
    event.add({ reason: 'config' })
    return 500
  }
  if (!ingestOn(env, event)) return 503
  const body = await readBody(request)
  if (body === null) {
    event.add({ reason: 'too_big' })
    return 413
  }
  const check = await verifySvix({
    secret,
    headers: {
      id: request.headers.get('svix-id'),
      timestamp: request.headers.get('svix-timestamp'),
      signature: request.headers.get('svix-signature'),
    },
    body,
    nowSeconds: Math.floor(nowMs() / 1000),
    toleranceSeconds: MAIL_LIMITS.webhookToleranceSeconds,
  })
  if (!check.ok) {
    event.add({ reason: check.reason })
    return check.reason === 'bad_secret' ? 500 : 401
  }
  event.add({ svix_id: check.id })
  return acceptEvent(ctx, check.id, body, event)
}

export function receiveWebhook(ctx: ActionCtx, request: Request): Promise<Response> {
  return withWideEvent({ kind: 'http', name: `POST ${WEBHOOK_PATH}` }, async (event) => {
    const status = await webhookStatus(ctx, request, event)
    event.add({ status })
    return reply(status)
  })
}

type BodyFields = {
  bodyText?: string
  bodyHtml?: string
  bodyTextFile?: Id<'_storage'>
  bodyHtmlFile?: Id<'_storage'>
}

async function storeText(ctx: ActionCtx, text: string, type: string): Promise<Id<'_storage'>> {
  return ctx.storage.store(new Blob([text], { type: `${type}; charset=utf-8` }))
}

async function storeBodies(
  ctx: ActionCtx,
  text: string | undefined,
  html: string | undefined,
): Promise<BodyFields> {
  const plan = planBodies(text, html)
  return {
    ...(plan.inlineText === undefined ? {} : { bodyText: plan.inlineText }),
    ...(plan.inlineHtml === undefined ? {} : { bodyHtml: plan.inlineHtml }),
    ...(plan.fileText === undefined
      ? {}
      : { bodyTextFile: await storeText(ctx, plan.fileText, 'text/plain') }),
    ...(plan.fileHtml === undefined
      ? {}
      : { bodyHtmlFile: await storeText(ctx, plan.fileHtml, 'text/plain') }),
  }
}

async function dropBodies(ctx: ActionCtx, bodies: BodyFields): Promise<void> {
  for (const file of [bodies.bodyTextFile, bodies.bodyHtmlFile]) {
    if (file !== undefined) await ctx.storage.delete(file)
  }
}

type IngestResult = { messageDocId: Id<'messages'> } | { errorCode: string }

async function storeReceived(
  ctx: ActionCtx,
  apiKey: string,
  emailId: ResendEmailId,
  event: EventBuilder,
): Promise<IngestResult> {
  const email = parseReceivedEmail(await getReceivedEmail(apiKey, emailId))
  if (email === null) return { errorCode: 'BAD_EMAIL' }
  const { skippedAttachments, ...fields } = inboundFields(email, emailId)
  const bodies = await storeBodies(ctx, email.text ?? undefined, email.html ?? undefined)
  const sortAt = msOfMoment(email.created_at)
  const stored = await ctx.runMutation(internal.ingest.storeMessage, {
    ...fields,
    ...bodies,
    direction: 'inbound',
    sortAt: Number.isFinite(sortAt) ? sortAt : nowMs(),
  })
  event.add({
    created: stored.created,
    attachments: stored.attachmentIds.length,
    attachments_skipped: skippedAttachments,
    body_in_file: bodies.bodyTextFile !== undefined || bodies.bodyHtmlFile !== undefined,
  })
  if (!stored.created) await dropBodies(ctx, bodies)
  if (stored.created && stored.attachmentIds.length > 0) {
    await ctx.scheduler.runAfter(0, internal.inbound.copyAttachments, {
      messageDocId: stored.messageDocId,
      emailId,
      attempt: 0,
    })
  }
  return { messageDocId: stored.messageDocId }
}

async function ingestEmail(
  ctx: ActionCtx,
  emailId: ResendEmailId,
  event: EventBuilder,
): Promise<IngestResult> {
  const env = safeEnv()
  if (env === null) return { errorCode: 'CONFIG' }
  if (!ingestOn(env, event)) return { errorCode: 'INGEST_OFF' }
  const apiKey = env.secrets.RESEND_API_KEY
  if (!apiKey) return { errorCode: 'NO_API_KEY' }
  try {
    return await storeReceived(ctx, apiKey, emailId, event)
  } catch (error) {
    return { errorCode: codeOf(error) }
  }
}

export const processReceivedEmail = internalAction({
  args: { emailId: vResendEmailId, logId: v.optional(v.id('webhookLog')) },
  returns: v.null(),
  handler: (ctx, args): Promise<null> =>
    withWideEvent({ kind: 'action', name: 'inbound:processReceivedEmail' }, async (event) => {
      event.add({ resend_id: args.emailId, from_reconcile: args.logId === undefined })
      const result = await ingestEmail(ctx, args.emailId, event)
      if ('errorCode' in result) event.add({ error_code: result.errorCode })
      if (args.logId !== undefined) {
        await ctx.runMutation(internal.ingest.finishWebhookEvent, { id: args.logId, ...result })
      }
      return null
    }),
})

type CopyOutcome = 'stored' | 'failed' | 'retry'

type PendingRow = { id: Id<'attachments'>; resendAttachmentId?: string }

async function freshDownloads(
  emailId: ResendEmailId,
): Promise<Map<string, AttachmentDownload> | null> {
  const apiKey = safeEnv()?.secrets.RESEND_API_KEY
  if (!apiKey) return null
  try {
    const list = parseAttachmentList(
      await listReceivedAttachments(apiKey, emailId, MAIL_LIMITS.attachmentsPerMessage),
    )
    return list === null ? null : new Map(list.map((item) => [item.id, item]))
  } catch {
    return null
  }
}

async function markFailed(ctx: ActionCtx, id: Id<'attachments'>): Promise<CopyOutcome> {
  await ctx.runMutation(internal.ingest.setAttachmentStored, { id })
  return 'failed'
}

async function copyOne(
  ctx: ActionCtx,
  row: PendingRow,
  downloads: Map<string, AttachmentDownload>,
): Promise<CopyOutcome> {
  const item = downloads.get(row.resendAttachmentId ?? '')
  if (item === undefined || item.size > MAIL_LIMITS.attachmentBytes) return markFailed(ctx, row.id)
  const result = await downloadLimited(item.download_url, MAIL_LIMITS.attachmentBytes).catch(
    () => null,
  )
  if (result === null || (!result.ok && result.reason === 'http_error')) return 'retry'
  if (!result.ok) return markFailed(ctx, row.id)
  const storageId = await ctx.storage.store(
    new Blob([result.bytes], { type: item.content_type ?? 'application/octet-stream' }),
  )
  await ctx.runMutation(internal.ingest.setAttachmentStored, { id: row.id, storageId })
  return 'stored'
}

async function copyAll(
  ctx: ActionCtx,
  pending: readonly PendingRow[],
  downloads: Map<string, AttachmentDownload> | null,
): Promise<{ outcomes: CopyOutcome[]; retry: PendingRow[] }> {
  const outcomes: CopyOutcome[] = []
  const retry: PendingRow[] = []
  for (const row of pending) {
    const outcome = downloads === null ? 'retry' : await copyOne(ctx, row, downloads)
    outcomes.push(outcome)
    if (outcome === 'retry') retry.push(row)
  }
  return { outcomes, retry }
}

export const copyAttachments = internalAction({
  args: { messageDocId: v.id('messages'), emailId: vResendEmailId, attempt: v.number() },
  returns: v.null(),
  handler: (ctx, args): Promise<null> =>
    withWideEvent({ kind: 'action', name: 'inbound:copyAttachments' }, async (event) => {
      const pending = await ctx.runQuery(internal.ingest.pendingAttachments, {
        messageDocId: args.messageDocId,
      })
      event.add({ attempt: args.attempt, pending: pending.length })
      if (pending.length === 0) return null
      const { outcomes, retry } = await copyAll(ctx, pending, await freshDownloads(args.emailId))
      const last = args.attempt + 1 >= MAIL_LIMITS.attachmentCopyAttempts
      if (retry.length > 0 && !last) {
        await ctx.scheduler.runAfter(
          MAIL_LIMITS.attachmentRetryBaseMs * 2 ** args.attempt,
          internal.inbound.copyAttachments,
          { ...args, attempt: args.attempt + 1 },
        )
      }
      if (last) for (const row of retry) await markFailed(ctx, row.id)
      event.add({
        stored: outcomes.filter((outcome) => outcome === 'stored').length,
        failed:
          outcomes.filter((outcome) => outcome === 'failed').length + (last ? retry.length : 0),
        retry: last ? 0 : retry.length,
      })
      return null
    }),
})

export const reconcileReceived = internalAction({
  args: {},
  returns: v.null(),
  handler: (ctx): Promise<null> =>
    withWideEvent({ kind: 'job', name: 'inbound:reconcileReceived' }, async (event) => {
      const env = safeEnv()
      const apiKey = env?.secrets.RESEND_API_KEY
      if (env === null || !apiKey || !ingestOn(env, event)) {
        event.add({ skipped: true })
        return null
      }
      const ids =
        parseReceivedIds(await listReceivedEmails(apiKey, MAIL_LIMITS.reconcilePage)) ?? []
      const unknown = await ctx.runQuery(internal.ingest.unknownEmailIds, { ids })
      for (const emailId of unknown) {
        await ctx.scheduler.runAfter(0, internal.inbound.processReceivedEmail, { emailId })
      }
      event.add({ listed: ids.length, scheduled: unknown.length })
      return null
    }),
})

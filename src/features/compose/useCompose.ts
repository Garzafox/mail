import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import {
  EMPTY_DRAFT,
  StorageIdSchema,
  type DeliveryView,
  type Draft,
  type SendHealth,
  type ReplyMode,
  type SendPayload,
} from './composeModel.ts'

export type ReplyTarget = Readonly<{ messageDocId: Id<'messages'>; mode: ReplyMode }>

export type DraftState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'missing' }>
  | Readonly<{ status: 'ready'; draft: Draft }>

export function useInitialDraft(target: ReplyTarget | undefined): DraftState {
  const reply = useQuery(api.compose.replyDraft, target ?? 'skip')
  if (target === undefined) return { status: 'ready', draft: EMPTY_DRAFT }
  if (reply === undefined) return { status: 'loading' }
  if (reply === null) return { status: 'missing' }
  return {
    status: 'ready',
    draft: {
      to: reply.recipients.to,
      cc: reply.recipients.cc,
      bcc: [],
      subject: reply.subject,
      bodyText: '',
    },
  }
}

export function useSendHealth(): SendHealth | undefined {
  const health = useQuery(api.mail.health, {})
  if (health === undefined) return undefined
  return { sendOn: health.sendOn, sentToday: health.sentToday, sendsPerDay: health.sendsPerDay }
}

export function useSendMail(target: ReplyTarget | undefined) {
  const send = useMutation(api.compose.send)
  return (payload: SendPayload) =>
    send({
      sendKey: payload.sendKey,
      to: [...payload.to],
      cc: [...payload.cc],
      bcc: [...payload.bcc],
      subject: payload.subject,
      bodyText: payload.bodyText,
      attachments: [...payload.attachments],
      ...(target === undefined ? {} : { replyTo: target.messageDocId }),
    })
}

export function useUpload() {
  const generateUploadUrl = useMutation(api.compose.generateUploadUrl)
  return async (file: File): Promise<Id<'_storage'>> => {
    const url = await generateUploadUrl({})
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    })
    if (!response.ok) throw new Error('upload-failed')
    const json: unknown = await response.json()
    return StorageIdSchema.parse(json).storageId
  }
}

export function useSendStatus(messageDocId: Id<'messages'>): DeliveryView | undefined {
  const view = useQuery(api.compose.sendStatus, { messageDocId })
  return view ?? undefined
}

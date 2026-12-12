import type { Id } from '../../../convex/_generated/dataModel'
import type { MailHealth } from '../../../convex/rules/health'
import type { DeliveryStatus } from '../../global/DeliveryBadge.tsx'

export type { MailHealth }

export const FOLDERS = ['inbox', 'sent', 'archive', 'trash'] as const

export type Folder = (typeof FOLDERS)[number]

export const FOLDER_LABELS: Readonly<Record<Folder, string>> = {
  inbox: 'Inbox',
  sent: 'Sent',
  archive: 'Archive',
  trash: 'Trash',
}

export function folderOf(value: string): Folder | null {
  return FOLDERS.find((folder) => folder === value) ?? null
}

export type MessageSummary = Readonly<{
  key: string
  threadId: string
  direction: 'inbound' | 'outbound'
  from: string
  fromName: string | undefined
  to: readonly string[]
  subject: string
  snippet: string
  sortAt: number
  isRead: boolean
  attachmentCount: number
  deliveryStatus?: DeliveryStatus
}>

export type ListState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{
      status: 'ready'
      items: readonly MessageSummary[]
      canLoadMore: boolean
      loadingMore: boolean
      loadMore: () => void
    }>

export type AttachmentView = Readonly<{
  id: string
  fileName: string
  contentType: string
  size: number
  status: 'pending' | 'stored' | 'failed'
}>

export type MessageBody = Readonly<{
  text: string | undefined
  html: string | undefined
  messageId: string
  textInFile: boolean
  htmlInFile: boolean
}>

export type MessageView = Readonly<{
  key: string
  replyId?: Id<'messages'>
  direction: 'inbound' | 'outbound'
  folder: Folder
  from: string
  fromName: string | undefined
  to: readonly string[]
  cc: readonly string[]
  subject: string
  sortAt: number
  isRead: boolean
  body: MessageBody
  attachments: readonly AttachmentView[]
  deliveryStatus?: DeliveryStatus
  deliveryError?: string
}>

export type ThreadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'missing' }>
  | Readonly<{
      status: 'ready'
      subject: string
      unreadCount: number
      messages: readonly MessageView[]
    }>

export type BulkAction = 'archive' | 'trash' | 'unread'

export type UnreadCount = Readonly<{ count: number; capped: boolean }>

export type MailActions = Readonly<{
  markThreadRead: (threadId: string) => Promise<void>
  markThreadUnread: (threadId: string) => Promise<void>
  bulk: (action: BulkAction, threadIds: readonly string[], from: Folder) => Promise<void>
  archive: (threadId: string, from: Folder) => Promise<void>
  trash: (threadId: string, from: Folder) => Promise<void>
  restore: (threadId: string, from: Folder) => Promise<void>
  download: (attachment: AttachmentView) => Promise<void>
}>

export type HealthState =
  Readonly<{ status: 'loading' }> | Readonly<{ status: 'ready'; health: MailHealth }>

export type MailSource = Readonly<{
  isSample: boolean
  useHealth: () => HealthState
  useList: (folder: Folder, unreadOnly: boolean) => ListState
  useUnreadCount: () => UnreadCount
  useThread: (threadId: string) => ThreadState
  useActions: () => MailActions
}>

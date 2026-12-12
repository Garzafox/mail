import { useMemo, useSyncExternalStore } from 'react'
import { nextPlacement, type FolderAction } from '../../../convex/rules/folders'
import { saveBlob } from './download.ts'
import { SAMPLE_ROWS, type SampleRow } from './sampleData.ts'
import type {
  BulkAction,
  Folder,
  HealthState,
  ListState,
  MailActions,
  MailSource,
  MessageSummary,
  ThreadState,
  UnreadCount,
} from './types.ts'

const NOW = 1796990400000
const SNIPPET_CHARS = 120

let rows: readonly SampleRow[] = SAMPLE_ROWS
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function snapshot(): readonly SampleRow[] {
  return rows
}

export function resetSample(): void {
  rows = SAMPLE_ROWS
  emit()
}

function snippetOf(row: SampleRow): string {
  const text = row.message.body.text ?? ''
  return text.replace(/\s+/g, ' ').trim().slice(0, SNIPPET_CHARS)
}

function summaryOf(row: SampleRow): MessageSummary {
  const m = row.message
  return {
    key: m.key,
    threadId: row.threadId,
    direction: m.direction,
    from: m.from,
    fromName: m.fromName,
    to: m.to,
    subject: m.subject,
    snippet: snippetOf(row),
    sortAt: m.sortAt,
    isRead: m.isRead,
    attachmentCount: m.attachments.length,
    ...(row.deliveryStatus === undefined ? {} : { deliveryStatus: row.deliveryStatus }),
  }
}

function listOf(all: readonly SampleRow[], folder: Folder, unreadOnly: boolean): ListState {
  const items = all
    .filter((row) => row.message.folder === folder && !(unreadOnly && row.message.isRead))
    .map(summaryOf)
    .sort((a, b) => b.sortAt - a.sortAt)
  return {
    status: 'ready',
    items,
    canLoadMore: false,
    loadingMore: false,
    loadMore: () => undefined,
  }
}

function threadOf(all: readonly SampleRow[], threadId: string): ThreadState {
  const found = all
    .filter((row) => row.threadId === threadId)
    .map((row) => row.message)
    .sort((a, b) => a.sortAt - b.sortAt)
  const first = found[0]
  if (first === undefined) return { status: 'missing' }
  return {
    status: 'ready',
    subject: first.subject,
    unreadCount: found.filter((m) => !m.isRead).length,
    messages: found,
  }
}

function useList(folder: Folder, unreadOnly: boolean): ListState {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return useMemo(() => listOf(all, folder, unreadOnly), [all, folder, unreadOnly])
}

function useUnreadCount(): UnreadCount {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return useMemo(
    () => ({
      count: all.filter((row) => row.message.folder === 'inbox' && !row.message.isRead).length,
      capped: false,
    }),
    [all],
  )
}

function useThread(threadId: string): ThreadState {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return useMemo(() => threadOf(all, threadId), [all, threadId])
}

function move(action: FolderAction) {
  return (threadId: string, from: Folder): Promise<void> => {
    rows = rows.map((row) => {
      if (row.threadId !== threadId || row.message.folder !== from) return row
      const placement = nextPlacement(action, row.message, NOW)
      return placement === null
        ? row
        : { ...row, message: { ...row.message, folder: placement.folder } }
    })
    emit()
    return Promise.resolve()
  }
}

function markUnread(threadId: string): Promise<void> {
  const target = rows.findLast(
    (row) => row.threadId === threadId && row.message.direction === 'inbound',
  )
  if (target !== undefined) {
    rows = rows.map((row) =>
      row === target ? { ...row, message: { ...row.message, isRead: false } } : row,
    )
    emit()
  }
  return Promise.resolve()
}

async function bulk(action: BulkAction, threadIds: readonly string[], from: Folder): Promise<void> {
  for (const threadId of threadIds) {
    await (action === 'unread' ? markUnread(threadId) : move(action)(threadId, from))
  }
}

const actions: MailActions = {
  markThreadUnread: markUnread,
  bulk,
  markThreadRead: (threadId) => {
    rows = rows.map((row) =>
      row.threadId === threadId ? { ...row, message: { ...row.message, isRead: true } } : row,
    )
    emit()
    return Promise.resolve()
  },
  archive: move('archive'),
  trash: move('trash'),
  restore: move('restore'),
  download: (attachment) => {
    saveBlob(new Blob(['Sample file']), attachment.fileName)
    return Promise.resolve()
  },
}

function useActions(): MailActions {
  return actions
}

const SAMPLE_HEALTH: HealthState = {
  status: 'ready',
  health: {
    ingestOn: true,
    sendOn: false,
    lastReceivedAt: NOW - 2 * 60 * 60 * 1000,
    lastSentAt: NOW - 26 * 60 * 60 * 1000,
    failedWebhooks24h: 2,
    failedWebhooksCapped: false,
    badSends: 1,
    sentToday: 3,
    sendsPerDay: 100,
  },
}

function useHealth(): HealthState {
  return SAMPLE_HEALTH
}

export const sampleSource: MailSource = {
  isSample: true,
  useHealth,
  useList,
  useUnreadCount,
  useThread,
  useActions,
}

import { useMutation, usePaginatedQuery, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import type { ThreadId } from '../../../convex/lib/brand'
import { threadIdOf } from '../../../convex/lib/threadId'
import { MAIL_LIMITS } from '../../../convex/lib/mailLimits'
import { clientEnv } from '../../global/env.ts'
import { useTokenGetter } from './authToken.ts'
import { fetchAttachment, saveBlob } from './download.ts'
import type {
  HealthState,
  ListState,
  MailActions,
  MailSource,
  MessageView,
  ThreadState,
  UnreadCount,
} from './types.ts'
import { folderOf, type Folder } from './types.ts'

function useList(folder: Folder, unreadOnly: boolean): ListState {
  const { results, status, loadMore } = usePaginatedQuery(
    api.mail.listFolder,
    unreadOnly ? { folder, unreadOnly } : { folder },
    { initialNumItems: MAIL_LIMITS.listPage },
  )
  if (status === 'LoadingFirstPage') return { status: 'loading' }
  return {
    status: 'ready',
    items: results.map((m) => ({
      key: m._id,
      threadId: m.threadId,
      direction: m.direction,
      from: m.from,
      fromName: m.fromName,
      to: m.to,
      subject: m.subject,
      snippet: m.snippet,
      sortAt: m.sortAt,
      isRead: m.isRead,
      attachmentCount: m.attachmentCount,
      ...(m.deliveryStatus === undefined ? {} : { deliveryStatus: m.deliveryStatus }),
    })),
    canLoadMore: status === 'CanLoadMore',
    loadingMore: status === 'LoadingMore',
    loadMore: () => {
      loadMore(MAIL_LIMITS.listPage)
    },
  }
}

function useUnreadCount(): UnreadCount {
  return useQuery(api.mail.inboxUnread, {}) ?? { count: 0, capped: false }
}

function useThread(threadId: string): ThreadState {
  const id: ThreadId | null = threadIdOf(threadId)
  const view = useQuery(api.mail.getThread, id === null ? 'skip' : { threadId: id })
  if (id === null || view === null) return { status: 'missing' }
  if (view === undefined) return { status: 'loading' }
  const messages: MessageView[] = view.messages.map(
    ({ message, attachments, bodyTextInFile, bodyHtmlInFile }) => ({
      key: message._id,
      replyId: message._id,
      direction: message.direction,
      folder: message.folder,
      from: message.from,
      fromName: message.fromName,
      to: message.to,
      cc: message.cc,
      subject: message.subject,
      sortAt: message.sortAt,
      isRead: message.isRead,
      body: {
        text: message.bodyText,
        html: message.bodyHtml,
        messageId: message._id,
        textInFile: bodyTextInFile,
        htmlInFile: bodyHtmlInFile,
      },
      ...(message.deliveryStatus === undefined ? {} : { deliveryStatus: message.deliveryStatus }),
      ...(message.deliveryError === undefined ? {} : { deliveryError: message.deliveryError }),
      attachments: attachments.map((a) => ({
        id: a._id,
        fileName: a.fileName,
        contentType: a.contentType,
        size: a.size,
        status: a.status,
      })),
    }),
  )
  return {
    status: 'ready',
    subject: view.thread.subject,
    unreadCount: view.thread.unreadCount,
    messages,
  }
}

function useHealth(): HealthState {
  const health = useQuery(api.mail.health, {})
  return health === undefined ? { status: 'loading' } : { status: 'ready', health }
}

function useActions(): MailActions {
  const markRead = useMutation(api.mail.markThreadRead)
  const markUnread = useMutation(api.mail.markThreadUnread)
  const bulk = useMutation(api.mail.bulkThreads)
  const archive = useMutation(api.mail.archiveThread)
  const trash = useMutation(api.mail.trashThread)
  const restore = useMutation(api.mail.restoreThread)
  const getToken = useTokenGetter()
  const move = (run: typeof archive) => async (threadId: string, from: Folder) => {
    const id = threadIdOf(threadId)
    if (id !== null && folderOf(from) !== null) await run({ threadId: id, from })
  }
  return {
    markThreadRead: async (threadId) => {
      const id = threadIdOf(threadId)
      if (id !== null) await markRead({ threadId: id })
    },
    markThreadUnread: async (threadId) => {
      const id = threadIdOf(threadId)
      if (id !== null) await markUnread({ threadId: id })
    },
    bulk: async (action, threadIds, from) => {
      const ids = threadIds.flatMap((threadId) => threadIdOf(threadId) ?? [])
      if (ids.length > 0) await bulk({ threadIds: ids, from, action })
    },
    archive: move(archive),
    trash: move(trash),
    restore: move(restore),
    download: async (attachment) => {
      const blob = await fetchAttachment(clientEnv.convexSiteUrl, attachment.id, await getToken())
      saveBlob(blob, attachment.fileName)
    },
  }
}

export const convexSource: MailSource = {
  isSample: false,
  useHealth,
  useList,
  useThread,
  useUnreadCount,
  useActions,
}

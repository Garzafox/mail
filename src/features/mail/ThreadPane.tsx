import { useEffect, useRef } from 'react'
import { useAnnounce } from './announce.ts'
import { localZone } from './format.ts'
import { useMailSource } from './MailSourceContext.tsx'
import { ThreadView, type ThreadCommand } from './ThreadView.tsx'
import type { Folder } from './types.ts'

type Props = Readonly<{ folder: Folder; threadId: string; onDone: () => void }>

const DONE_TEXT: Readonly<Record<ThreadCommand, string>> = {
  archive: 'Moved to the archive.',
  trash: 'Moved to the trash. The app deletes it after 30 days.',
  restore: 'Moved back.',
  unread: 'Marked unread.',
}

export function ThreadPane({ folder, threadId, onDone }: Props) {
  const source = useMailSource()
  const state = source.useThread(threadId)
  const actions = source.useActions()
  const announce = useAnnounce()
  const marked = useRef<string | null>(null)
  const unread = state.status === 'ready' && state.unreadCount > 0
  useEffect(() => {
    if (!unread || marked.current === threadId) return
    marked.current = threadId
    actions.markThreadRead(threadId).catch(() => {
      marked.current = null
    })
  }, [unread, threadId, actions])
  const run = (command: ThreadCommand) => {
    if (command === 'unread') marked.current = threadId
    const done =
      command === 'unread' ? actions.markThreadUnread(threadId) : actions[command](threadId, folder)
    done.then(
      () => {
        announce(DONE_TEXT[command])
        onDone()
      },
      () => {
        announce('The change failed. Try again.')
      },
    )
  }
  return (
    <ThreadView
      folder={folder}
      state={state}
      zone={localZone()}
      onDownload={actions.download}
      onCommand={run}
    />
  )
}

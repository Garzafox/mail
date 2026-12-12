import { Link } from '@tanstack/react-router'
import { useCallback, useState, type ReactNode } from 'react'
import { signOut } from '../../global/authClient.ts'
import { cssClass } from '../../global/cssClass.ts'
import { AnnounceContext } from './announce.ts'
import { localZone } from './format.ts'
import { HealthLine } from './HealthLine.tsx'
import styles from './MailLayout.module.css'
import { MailErrorBoundary } from './MailErrorBoundary.tsx'
import { useMailSource } from './MailSourceContext.tsx'
import { MessageList } from './MessageList.tsx'
import { SignOutButton } from './SignOutButton.tsx'
import { FolderLink, useMailTree } from './tree.tsx'
import { FOLDERS, FOLDER_LABELS, type Folder, type MessageSummary } from './types.ts'

const c = (name: string) => cssClass(styles, name)

type Props = Readonly<{
  folder: Folder
  currentThreadId: string | undefined
  onOpen: (item: MessageSummary) => void
  now: number
  children: ReactNode
}>

function FolderNav({ folder }: Readonly<{ folder: Folder }>) {
  return (
    <nav aria-label="Folders" className={c('nav')}>
      <ul className={c('tabs')}>
        {FOLDERS.map((name) => (
          <li key={name}>
            <FolderLink
              folder={name}
              className={c('tab')}
              aria-current={name === folder ? 'page' : undefined}
            >
              {FOLDER_LABELS[name]}
            </FolderLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function FolderList({ folder, currentThreadId, onOpen, now }: Omit<Props, 'children'>) {
  const source = useMailSource()
  const state = source.useList(folder)
  return (
    <MessageList
      folder={folder}
      state={state}
      currentThreadId={currentThreadId}
      onOpen={onOpen}
      now={now}
      zone={localZone()}
    />
  )
}

export function MailLayout({ children, ...props }: Props) {
  const source = useMailSource()
  const tree = useMailTree()
  const [status, setStatus] = useState('')
  const announce = useCallback((message: string) => {
    setStatus(message)
  }, [])
  return (
    <AnnounceContext.Provider value={announce}>
      <div
        className={c('mail')}
        data-wide=""
        data-thread-open={props.currentThreadId ? '' : undefined}
      >
        <h1 className={c('title')}>Mail</h1>
        {source.isSample ? (
          <p className={c('sample')}>Sample data. Set VITE_CONVEX_URL to read your own mail.</p>
        ) : null}
        <div className={c('bar')}>
          <FolderNav folder={props.folder} />
          <div className={c('actions')}>
            {tree === 'app' ? (
              <Link to="/compose" search={{}} className={c('tab')}>
                New message
              </Link>
            ) : null}
            <SignOutButton onSignOut={signOut} />
          </div>
        </div>
        <MailErrorBoundary label="the health summary">
          <HealthLine now={props.now} />
        </MailErrorBoundary>
        <p role="status" className={c('status')}>
          {status}
        </p>
        <div className={c('panes')}>
          <div className={c('listPane')}>
            <MailErrorBoundary label="the message list">
              <FolderList {...props} />
            </MailErrorBoundary>
          </div>
          <div className={c('threadPane')}>
            <MailErrorBoundary label="this message">{children}</MailErrorBoundary>
          </div>
        </div>
      </div>
    </AnnounceContext.Provider>
  )
}

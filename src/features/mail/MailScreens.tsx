import { useParams } from '@tanstack/react-router'
import { clientNowMs } from '../../global/clock.ts'
import { MailLayout } from './MailLayout.tsx'
import { MailSourceContext, defaultSource } from './MailSourceContext.tsx'
import { sampleSource } from './sampleSource.ts'
import { ThreadPane } from './ThreadPane.tsx'
import { MailTreeContext, useMailNav, type MailTree } from './tree.tsx'
import { folderOf, type Folder } from './types.ts'

export function FolderScreen({ tree }: Readonly<{ tree: MailTree }>) {
  const params = useParams({ strict: false })
  const folder = folderOf(params.folder ?? '')
  if (folder === null) return <p role="alert">This folder does not exist.</p>
  return (
    <MailTreeContext.Provider value={tree}>
      <MailSourceContext.Provider value={tree === 'sample' ? sampleSource : defaultSource}>
        <FolderFrame folder={folder} threadId={params.threadId} />
      </MailSourceContext.Provider>
    </MailTreeContext.Provider>
  )
}

function FolderFrame({
  folder,
  threadId,
}: Readonly<{ folder: Folder; threadId: string | undefined }>) {
  const nav = useMailNav()
  return (
    <MailLayout
      folder={folder}
      currentThreadId={threadId}
      now={clientNowMs()}
      onOpen={(item) => {
        nav.toThread(folder, item.threadId)
      }}
    >
      {threadId === undefined ? (
        <p className="muted">Select a message to read it.</p>
      ) : (
        <ThreadScreen />
      )}
    </MailLayout>
  )
}

export function ThreadScreen() {
  const params = useParams({ strict: false })
  const nav = useMailNav()
  const folder = folderOf(params.folder ?? '') ?? 'inbox'
  const threadId = params.threadId ?? ''
  return (
    <ThreadPane
      key={threadId}
      folder={folder}
      threadId={threadId}
      onDone={() => {
        nav.toFolder(folder)
      }}
    />
  )
}

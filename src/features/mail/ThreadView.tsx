import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import { DeliveryBadge, STATUS_TEXT } from '../../global/DeliveryBadge.tsx'
import { AttachmentList } from './AttachmentList.tsx'
import { formatFullDate } from './format.ts'
import { MessageBodyView } from './MessageBody.tsx'
import { FolderLink } from './tree.tsx'
import styles from './ThreadView.module.css'
import {
  FOLDER_LABELS,
  type Folder,
  type MailActions,
  type MessageView,
  type ThreadState,
} from './types.ts'

const c = (name: string) => cssClass(styles, name)

export type ThreadCommand = 'archive' | 'trash' | 'restore' | 'unread'

type Props = Readonly<{
  folder: Folder
  state: ThreadState
  zone: string
  onDownload: MailActions['download']
  onCommand: (command: ThreadCommand) => void
}>

function Address({ label, list }: Readonly<{ label: string; list: readonly string[] }>) {
  if (list.length === 0) return null
  return (
    <>
      <dt>{label}</dt>
      <dd>{list.join(', ')}</dd>
    </>
  )
}

const BAD_DELIVERY = ['bounced', 'complained', 'failed'] as const

function DeliveryBanner({ message }: Readonly<{ message: MessageView }>) {
  const status = message.deliveryStatus
  if (message.direction !== 'outbound' || status === undefined) return null
  if (!BAD_DELIVERY.some((bad) => bad === status)) return null
  return (
    <p role="alert" className={c('deliveryBanner')}>
      <DeliveryBadge status={status} />
      <span>
        This message was not delivered ({STATUS_TEXT[status]}).
        {message.deliveryError === undefined ? '' : ` Reason code: ${message.deliveryError}.`}
      </span>
    </p>
  )
}

function MessageCard({
  message,
  zone,
  onDownload,
}: Readonly<{ message: MessageView; zone: string; onDownload: MailActions['download'] }>) {
  const who = message.fromName ?? message.from
  return (
    <section className={c('message')} aria-label={`Message from ${who}`}>
      <header className={c('header')}>
        <p className={c('from')}>
          {who}
          {message.fromName === undefined ? null : (
            <span className={c('address')}> {message.from}</span>
          )}
        </p>
        <time className={c('date')}>{formatFullDate(message.sortAt, zone)}</time>
        <dl className={c('people')}>
          <Address label="To" list={message.to} />
          <Address label="Cc" list={message.cc} />
        </dl>
      </header>
      <DeliveryBanner message={message} />
      <MessageBodyView body={message.body} />
      <AttachmentList attachments={message.attachments} onDownload={onDownload} />
    </section>
  )
}

function lastReceived(messages: readonly MessageView[]): MessageView | undefined {
  return messages.findLast((message) => message.direction === 'inbound')
}

function ReplyLinks({ messages }: Readonly<{ messages: readonly MessageView[] }>) {
  const id = lastReceived(messages)?.replyId
  if (id === undefined) return null
  return (
    <>
      <Link to="/compose" search={{ reply: id, mode: 'reply' }} className={c('action')}>
        Reply
      </Link>
      <Link to="/compose" search={{ reply: id, mode: 'replyAll' }} className={c('action')}>
        Reply all
      </Link>
    </>
  )
}

function Toolbar({
  folder,
  messages,
  onCommand,
}: Readonly<{
  folder: Folder
  messages: readonly MessageView[]
  onCommand: (command: ThreadCommand) => void
}>) {
  const button = (command: ThreadCommand, label: string): ReactNode => (
    <button
      type="button"
      className={c('action')}
      onClick={() => {
        onCommand(command)
      }}
    >
      {label}
    </button>
  )
  return (
    <div className={c('toolbar')} role="group" aria-label="Actions for this conversation">
      <ReplyLinks messages={messages} />
      {folder === 'inbox' ? button('archive', 'Archive') : null}
      {folder === 'trash' || folder === 'sent' ? null : button('unread', 'Mark unread')}
      {folder === 'archive' || folder === 'trash' ? button('restore', 'Move back') : null}
      {folder === 'trash' ? null : button('trash', 'Delete')}
    </div>
  )
}

export function ThreadView({ folder, state, zone, onDownload, onCommand }: Props) {
  const back = (
    <FolderLink folder={folder} className={c('back')}>
      Back to {FOLDER_LABELS[folder].toLowerCase()}
    </FolderLink>
  )
  if (state.status === 'loading') {
    return (
      <div className={c('thread')}>
        {back}
        <p role="status" className={c('note')}>
          Loading conversation
        </p>
      </div>
    )
  }
  if (state.status === 'missing') {
    return (
      <div className={c('thread')}>
        {back}
        <p role="alert" className={c('note')}>
          This conversation does not exist. The app may have deleted it.
        </p>
      </div>
    )
  }
  return (
    <article className={c('thread')} aria-labelledby="thread-subject">
      {back}
      <header className={c('top')}>
        <h2 id="thread-subject" className={c('subject')}>
          {state.subject}
        </h2>
        <Toolbar folder={folder} messages={state.messages} onCommand={onCommand} />
      </header>
      {state.messages.map((message) => (
        <MessageCard key={message.key} message={message} zone={zone} onDownload={onDownload} />
      ))}
    </article>
  )
}

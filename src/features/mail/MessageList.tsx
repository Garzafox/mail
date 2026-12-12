import { Button } from 'react-aria-components/Button'
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox'
import type { Selection } from 'react-aria-components/ListBox'
import { cssClass } from '../../global/cssClass.ts'
import { DeliveryBadge, STATUS_TEXT } from '../../global/DeliveryBadge.tsx'
import { formatWhen, senderLabel } from './format.ts'
import styles from './MessageList.module.css'
import { FOLDER_LABELS, type Folder, type ListState, type MessageSummary } from './types.ts'

const c = (name: string) => cssClass(styles, name)

const EMPTY_TEXT: Readonly<Record<Folder, string>> = {
  inbox: 'No mail in the inbox.',
  sent: 'You have sent no mail yet.',
  archive: 'The archive is empty.',
  trash: 'The trash is empty. The app deletes mail 30 days after you move it here.',
}

function statusText(item: MessageSummary): string {
  return item.direction === 'outbound' && item.deliveryStatus !== undefined
    ? `. ${STATUS_TEXT[item.deliveryStatus]}`
    : ''
}

type SelectionState = Readonly<{
  keys: ReadonlySet<string>
  onChange: (keys: ReadonlySet<string>) => void
}>

type Props = Readonly<{
  folder: Folder
  state: ListState
  currentThreadId: string | undefined
  onOpen: (item: MessageSummary) => void
  now: number
  zone: string
  unreadOnly?: boolean
  selection?: SelectionState | undefined
}>

function keysOf(selection: Selection, items: readonly MessageSummary[]): ReadonlySet<string> {
  return selection === 'all'
    ? new Set(items.map((item) => item.key))
    : new Set([...selection].map(String))
}

function selectionProps(
  selection: SelectionState | undefined,
  items: readonly MessageSummary[],
  open: (key: string | number) => void,
) {
  if (selection === undefined) return { selectionMode: 'none', onAction: open } as const
  return {
    selectionMode: 'multiple',
    selectedKeys: selection.keys,
    onSelectionChange: (next: Selection) => {
      selection.onChange(keysOf(next, items))
    },
  } as const
}

function emptyText(folder: Folder, unreadOnly: boolean): string {
  return unreadOnly ? 'No unread mail in this folder.' : EMPTY_TEXT[folder]
}

export function MessageList({
  folder,
  state,
  currentThreadId,
  onOpen,
  now,
  zone,
  unreadOnly = false,
  selection,
}: Props) {
  if (state.status === 'loading') {
    return (
      <p role="status" className={c('note')}>
        Loading messages
      </p>
    )
  }
  if (state.items.length === 0) {
    return <p className={c('note')}>{emptyText(folder, unreadOnly)}</p>
  }
  const items = state.items
  const open = (key: string | number) => {
    const item = state.items.find((candidate) => candidate.key === key)
    if (item) onOpen(item)
  }
  return (
    <>
      <ListBox
        className={c('list')}
        aria-label={`${FOLDER_LABELS[folder]} messages`}
        {...selectionProps(selection, items, open)}
        items={state.items}
      >
        {(item) => (
          <ListBoxItem
            id={item.key}
            className={c('item')}
            textValue={`${item.isRead ? '' : 'Unread. '}${senderLabel(item)}. ${item.subject}${statusText(item)}`}
            data-unread={item.isRead ? undefined : ''}
            data-current={item.threadId === currentThreadId ? '' : undefined}
          >
            <span className={c('sender')}>
              {item.isRead ? null : <span className={c('hidden')}>Unread. </span>}
              {senderLabel(item)}
            </span>
            <time className={c('time')}>{formatWhen(item.sortAt, now, zone)}</time>
            <span className={c('subject')}>{item.subject}</span>
            <span className={c('snippet')}>{item.snippet}</span>
            {item.attachmentCount > 0 ? (
              <span className={c('clip')}>
                {String(item.attachmentCount)} attachment{item.attachmentCount === 1 ? '' : 's'}
              </span>
            ) : null}
            {item.direction === 'outbound' && item.deliveryStatus !== undefined ? (
              <span className={c('status')}>
                <DeliveryBadge status={item.deliveryStatus} />
              </span>
            ) : null}
          </ListBoxItem>
        )}
      </ListBox>
      {state.canLoadMore || state.loadingMore ? (
        <Button className={c('more')} isDisabled={state.loadingMore} onPress={state.loadMore}>
          {state.loadingMore ? 'Loading' : 'Load more'}
        </Button>
      ) : null}
    </>
  )
}

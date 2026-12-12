import { MAIL_LIMITS } from '../../../convex/lib/mailLimits'
import { cssClass } from '../../global/cssClass.ts'
import styles from './ListToolbar.module.css'
import type { BulkAction, Folder } from './types.ts'

const c = (name: string) => cssClass(styles, name)

type Props = Readonly<{
  folder: Folder
  unreadOnly: boolean
  onUnreadOnly: (next: boolean) => void
  selecting: boolean
  onSelecting: (next: boolean) => void
  selectedCount: number
  busy: boolean
  onBulk: (action: BulkAction) => void
}>

export function ListToolbar({
  folder,
  unreadOnly,
  onUnreadOnly,
  selecting,
  onSelecting,
  selectedCount,
  busy,
  onBulk,
}: Props) {
  const tooMany = selectedCount > MAIL_LIMITS.bulkThreads
  const idle = busy || selectedCount === 0 || tooMany
  const act = (action: BulkAction, label: string) => (
    <button
      type="button"
      className={c('button')}
      disabled={idle}
      onClick={() => {
        onBulk(action)
      }}
    >
      {label}
    </button>
  )
  return (
    <div className={c('toolbar')} role="group" aria-label="List controls">
      <button
        type="button"
        className={c('button')}
        aria-pressed={unreadOnly}
        onClick={() => {
          onUnreadOnly(!unreadOnly)
        }}
      >
        Unread only
      </button>
      <button
        type="button"
        className={c('button')}
        aria-pressed={selecting}
        onClick={() => {
          onSelecting(!selecting)
        }}
      >
        Select
      </button>
      {selecting ? (
        <>
          <span role="status" className={c('count')}>
            {String(selectedCount)} selected
          </span>
          {folder === 'inbox' ? act('archive', 'Archive') : null}
          {folder === 'trash' ? null : act('trash', 'Delete')}
          {folder === 'trash' || folder === 'sent' ? null : act('unread', 'Mark unread')}
          {tooMany ? (
            <span role="alert" className={c('count')}>
              Select {String(MAIL_LIMITS.bulkThreads)} or fewer.
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

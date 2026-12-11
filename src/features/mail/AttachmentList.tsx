import { useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './AttachmentList.module.css'
import { formatBytes } from './format.ts'
import type { AttachmentView } from './types.ts'

const c = (name: string) => cssClass(styles, name)

type Props = Readonly<{
  attachments: readonly AttachmentView[]
  onDownload: (attachment: AttachmentView) => Promise<void>
}>

export function AttachmentList({ attachments, onDownload }: Props) {
  const [failed, setFailed] = useState<string | null>(null)
  if (attachments.length === 0) return null
  const download = (attachment: AttachmentView) => {
    setFailed(null)
    onDownload(attachment).catch(() => {
      setFailed(attachment.id)
    })
  }
  return (
    <section aria-label="Attachments">
      <ul className={c('list')}>
        {attachments.map((attachment) => (
          <li key={attachment.id} className={c('item')}>
            <span className={c('name')}>{attachment.fileName}</span>
            <span className={c('size')}>{formatBytes(attachment.size)}</span>
            {attachment.status === 'stored' ? (
              <button
                type="button"
                className={c('button')}
                aria-label={`Download ${attachment.fileName}`}
                onClick={() => {
                  download(attachment)
                }}
              >
                Download
              </button>
            ) : (
              <span className={c('size')}>
                {attachment.status === 'pending' ? 'Saving' : 'Not available'}
              </span>
            )}
            {failed === attachment.id ? (
              <span role="alert" className={c('error')}>
                The download failed. Sign in again and try once more.
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

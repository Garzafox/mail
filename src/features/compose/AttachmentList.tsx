import { useId, type ChangeEvent } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './Compose.module.css'
import {
  ATTACHMENT_LIMIT_BYTES,
  formatBytes,
  totalBytes,
  type AttachedFile,
} from './composeModel.ts'

const c = (name: string) => cssClass(styles, name)

const STATE_TEXT: Readonly<Record<AttachedFile['state'], string>> = {
  uploading: 'Uploading',
  ready: '',
  failed: 'Upload failed',
}

type Props = Readonly<{
  files: readonly AttachedFile[]
  disabled: boolean
  onAdd: (files: File[]) => void
  onRemove: (key: string) => void
}>

export function AttachmentList({ files, disabled, onAdd, onRemove }: Props) {
  const inputId = useId()
  const add = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (picked.length > 0) onAdd(picked)
  }
  return (
    <div className={c('attachments')}>
      <div className={c('attachBar')}>
        <input
          id={inputId}
          className={c('fileInput')}
          type="file"
          multiple
          disabled={disabled}
          onChange={add}
        />
        <label
          htmlFor={inputId}
          className={c('secondaryButton')}
          data-disabled={disabled || undefined}
        >
          Attach files
        </label>
        <span className={c('meter')}>
          {formatBytes(totalBytes(files))} of {formatBytes(ATTACHMENT_LIMIT_BYTES)}
        </span>
      </div>
      {files.length > 0 && (
        <ul className={c('fileList')} aria-label="Attached files">
          {files.map((file) => (
            <li key={file.key} className={c('fileRow')} data-state={file.state}>
              <span className={c('fileName')}>{file.fileName}</span>
              <span className={c('fileMeta')}>
                {STATE_TEXT[file.state] || formatBytes(file.size)}
              </span>
              <button
                type="button"
                className={c('textButton')}
                aria-label={`Remove ${file.fileName}`}
                onClick={() => {
                  onRemove(file.key)
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

import { useId, useState, type ReactNode } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'
import { cssClass } from '../../global/cssClass.ts'
import { AttachmentList } from './AttachmentList.tsx'
import styles from './Compose.module.css'
import {
  errorText,
  fitsAttachments,
  newSendKey,
  recipientCount,
  type AttachedFile,
  type Draft,
  type RecipientField as Field,
  type SendHealth,
  type SendPayload,
} from './composeModel.ts'
import { RecipientField } from './RecipientField.tsx'

const c = (name: string) => cssClass(styles, name)

export const TOO_BIG_TEXT = 'The files are larger than 20 MB in total, or there are more than 20.'
export const WAIT_UPLOAD_TEXT = 'Wait until the files finish uploading.'
export const REMOVE_FAILED_TEXT = 'Remove the files that did not upload.'
export const NO_RECIPIENT_TEXT = 'Add at least one recipient.'

type Props = Readonly<{
  heading: string
  initial: Draft
  cancel: ReactNode
  onSend: (payload: SendPayload) => Promise<void>
  onUpload: (file: File) => Promise<Id<'_storage'>>
  health?: SendHealth | undefined
}>

function useAttachments(onUpload: Props['onUpload'], setError: (text: string | null) => void) {
  const [files, setFiles] = useState<AttachedFile[]>([])
  const update = (key: string, patch: Partial<AttachedFile>) => {
    setFiles((list) => list.map((file) => (file.key === key ? { ...file, ...patch } : file)))
  }
  const add = (picked: File[]) => {
    if (!fitsAttachments(files, picked)) {
      setError(TOO_BIG_TEXT)
      return
    }
    setError(null)
    const added = picked.map((file) => ({
      key: crypto.randomUUID(),
      fileName: file.name,
      size: file.size,
      state: 'uploading' as const,
    }))
    setFiles((list) => [...list, ...added])
    added.forEach((entry, i) => {
      const file = picked[i]
      if (file === undefined) return
      onUpload(file).then(
        (storageId) => {
          update(entry.key, { state: 'ready', storageId })
        },
        () => {
          update(entry.key, { state: 'failed' })
        },
      )
    })
  }
  const remove = (key: string) => {
    setFiles((list) => list.filter((file) => file.key !== key))
  }
  return { files, add, remove }
}

function blockReason(draft: Draft, files: readonly AttachedFile[]): string | null {
  if (recipientCount(draft) === 0) return NO_RECIPIENT_TEXT
  if (files.some((file) => file.state === 'uploading')) return WAIT_UPLOAD_TEXT
  if (files.some((file) => file.state === 'failed')) return REMOVE_FAILED_TEXT
  return null
}

function readyFiles(files: readonly AttachedFile[]) {
  return files.flatMap((file) =>
    file.storageId === undefined ? [] : [{ storageId: file.storageId, fileName: file.fileName }],
  )
}

type FieldsProps = Readonly<{
  draft: Draft
  setDraft: (next: Draft) => void
  showCopies: boolean
  onShowCopies: () => void
}>

function DraftFields({ draft, setDraft, showCopies, onShowCopies }: FieldsProps) {
  const subjectId = useId()
  const bodyId = useId()
  const setField = (field: Field) => (next: string[]) => {
    setDraft({ ...draft, [field]: next })
  }
  return (
    <div className={c('fields')}>
      <RecipientField
        label="To"
        addresses={draft.to}
        onChange={setField('to')}
        placeholder="name@example.com"
      />
      {showCopies ? (
        <>
          <RecipientField label="Cc" addresses={draft.cc} onChange={setField('cc')} />
          <RecipientField label="Bcc" addresses={draft.bcc} onChange={setField('bcc')} />
        </>
      ) : (
        <button type="button" className={c('textButton')} onClick={onShowCopies}>
          Add Cc and Bcc
        </button>
      )}
      <div className={c('field')}>
        <label className={c('fieldLabel')} htmlFor={subjectId}>
          Subject
        </label>
        <input
          id={subjectId}
          className={c('textInput')}
          type="text"
          value={draft.subject}
          onChange={(event) => {
            setDraft({ ...draft, subject: event.target.value })
          }}
        />
      </div>
      <div className={c('field')}>
        <label className={c('fieldLabel')} htmlFor={bodyId}>
          Message
        </label>
        <textarea
          id={bodyId}
          className={c('body')}
          rows={12}
          value={draft.bodyText}
          onChange={(event) => {
            setDraft({ ...draft, bodyText: event.target.value })
          }}
        />
      </div>
    </div>
  )
}

export function quotaText(health: SendHealth): string {
  return `Sent ${String(health.sentToday)} of ${String(health.sendsPerDay)} today`
}

function SendHealthNotice({ health }: Readonly<{ health: SendHealth | undefined }>) {
  if (health === undefined) return null
  const full = health.sentToday >= health.sendsPerDay
  return (
    <>
      {health.sendOn ? null : (
        <p className={c('formError')} role="alert">
          Sending is off. The app sends no mail.
        </p>
      )}
      <p className={c(full ? 'formError' : 'muted')} role="status">
        {quotaText(health)}
        {full ? '. The daily limit is reached.' : ''}
      </p>
    </>
  )
}

export function ComposeForm({ heading, initial, cancel, onSend, onUpload, health }: Props) {
  const headingId = useId()
  const [draft, setDraft] = useState<Draft>(initial)
  const [sendKey] = useState(newSendKey)
  const [showCopies, setShowCopies] = useState(initial.cc.length + initial.bcc.length > 0)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const attachments = useAttachments(onUpload, setError)

  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    const blocked = blockReason(draft, attachments.files)
    if (blocked !== null) {
      setError(blocked)
      return
    }
    setSending(true)
    setError(null)
    onSend({ ...draft, sendKey, attachments: readyFiles(attachments.files) }).catch(
      (failure: unknown) => {
        setError(errorText(failure))
        setSending(false)
      },
    )
  }

  return (
    <form className={c('compose')} aria-labelledby={headingId} onSubmit={submit} noValidate>
      <h1 id={headingId} className={c('heading')}>
        {heading}
      </h1>
      <SendHealthNotice health={health} />
      <DraftFields
        draft={draft}
        setDraft={setDraft}
        showCopies={showCopies}
        onShowCopies={() => {
          setShowCopies(true)
        }}
      />
      <AttachmentList
        files={attachments.files}
        disabled={sending}
        onAdd={attachments.add}
        onRemove={attachments.remove}
      />
      {error !== null && (
        <p className={c('formError')} role="alert">
          {error}
        </p>
      )}
      <div className={c('actions')}>
        <button type="submit" className={c('primaryButton')} disabled={sending}>
          {sending ? 'Sending' : 'Send'}
        </button>
        {cancel}
      </div>
    </form>
  )
}

import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'
import {
  ComposeForm,
  SentPanel,
  useInitialDraft,
  useSendHealth,
  useSendMail,
  useSendStatus,
  useUpload,
  type ReplyTarget,
} from '../../features/compose/index.ts'
import { z } from '../../global/zod.ts'

const MessageDocId = z.pipe(
  z.string().check(z.regex(/^[A-Za-z0-9_-]{1,64}$/)),
  z.custom<Id<'messages'>>(),
)

const Search = z.object({
  reply: z.catch(z.optional(MessageDocId), undefined),
  mode: z.catch(z.optional(z.enum(['reply', 'replyAll'])), undefined),
})

export const Route = createFileRoute('/_authed/compose')({
  validateSearch: (search) => Search.parse(search),
  component: ComposePage,
})

const HEADINGS = { new: 'New message', reply: 'Reply', replyAll: 'Reply all' } as const

function Sent({ messageDocId }: Readonly<{ messageDocId: Id<'messages'> }>) {
  const view = useSendStatus(messageDocId)
  return (
    <SentPanel
      view={view}
      actions={
        <>
          <Link to="/compose" search={{}} reloadDocument>
            Write another message
          </Link>
          <Link to="/">Back to mail</Link>
        </>
      }
    />
  )
}

function ComposePage() {
  const { reply, mode } = Route.useSearch()
  const target: ReplyTarget | undefined =
    reply === undefined ? undefined : { messageDocId: reply, mode: mode ?? 'reply' }
  const initial = useInitialDraft(target)
  const send = useSendMail(target)
  const upload = useUpload()
  const health = useSendHealth()
  const [sentId, setSentId] = useState<Id<'messages'> | null>(null)

  if (sentId !== null) return <Sent messageDocId={sentId} />
  if (initial.status === 'loading') return <p className="muted">Loading the message</p>
  if (initial.status === 'missing') {
    return <p role="alert">The message that you reply to is gone.</p>
  }
  return (
    <ComposeForm
      heading={HEADINGS[target?.mode ?? 'new']}
      initial={initial.draft}
      cancel={<Link to="/">Cancel</Link>}
      onUpload={upload}
      health={health}
      onSend={async (payload) => {
        const result = await send(payload)
        setSentId(result.messageDocId)
      }}
    />
  )
}

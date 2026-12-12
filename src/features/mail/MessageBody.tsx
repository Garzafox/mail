import { Suspense, lazy, useEffect, useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './MessageBody.module.css'
import { clientEnv } from '../../global/env.ts'
import { useTokenGetter } from './authToken.ts'
import { fetchBody, type BodyPart } from './download.ts'
import type { MessageBody as Body } from './types.ts'

const c = (name: string) => cssClass(styles, name)

const HtmlFrame = lazy(() => import('./HtmlFrame.tsx'))

function Loading() {
  return (
    <p role="status" className={c('note')}>
      Loading message
    </p>
  )
}

type Loaded =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'error' }>
  | Readonly<{ status: 'ready'; text: string }>

type Stored = Readonly<{ inline: string | undefined; inFile: boolean; part: BodyPart }>

function useStoredText(messageId: string, { inline, inFile, part }: Stored): Loaded {
  const getToken = useTokenGetter()
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  useEffect(() => {
    if (inline !== undefined || !inFile) return
    const controller = new AbortController()
    getToken()
      .then((token) =>
        fetchBody({
          siteUrl: clientEnv.convexSiteUrl,
          messageId,
          part,
          token,
          signal: controller.signal,
        }),
      )
      .then((text) => {
        setLoaded({ status: 'ready', text })
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ status: 'error' })
      })
    return () => {
      controller.abort()
    }
  }, [getToken, messageId, inline, inFile, part])
  return inline === undefined ? loaded : { status: 'ready', text: inline }
}

export function MessageBodyView({ body }: Readonly<{ body: Body }>) {
  const html = useStoredText(body.messageId, {
    inline: body.html,
    inFile: body.htmlInFile,
    part: 'html',
  })
  const text = useStoredText(body.messageId, {
    inline: body.text,
    inFile: body.textInFile,
    part: 'text',
  })
  const wantsHtml = body.html !== undefined || body.htmlInFile
  if (!wantsHtml && body.text === undefined && !body.textInFile) {
    return <p className={c('note')}>This message has no text.</p>
  }
  const chosen = wantsHtml ? html : text
  if (chosen.status === 'loading') {
    return (
      <p role="status" className={c('note')}>
        Loading message
      </p>
    )
  }
  if (chosen.status === 'error') {
    return (
      <p role="alert" className={c('note')}>
        The app could not load this message. Try again later.
      </p>
    )
  }
  if (!wantsHtml) return <p className={c('text')}>{chosen.text}</p>
  return (
    <Suspense fallback={<Loading />}>
      <HtmlFrame html={chosen.text} />
    </Suspense>
  )
}

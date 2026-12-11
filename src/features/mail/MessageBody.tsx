import { Suspense, lazy, useEffect, useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './MessageBody.module.css'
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

function useStoredText(inline: string | undefined, url: string | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  useEffect(() => {
    if (inline !== undefined || url === null) return
    const controller = new AbortController()
    fetch(url, { signal: controller.signal, credentials: 'omit' })
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error('REFUSED'))))
      .then((text) => {
        setLoaded({ status: 'ready', text })
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ status: 'error' })
      })
    return () => {
      controller.abort()
    }
  }, [inline, url])
  return inline === undefined ? loaded : { status: 'ready', text: inline }
}

function hasContent(inline: string | undefined, url: string | null): boolean {
  return inline !== undefined || url !== null
}

export function MessageBodyView({ body }: Readonly<{ body: Body }>) {
  const html = useStoredText(body.html, body.htmlUrl)
  const text = useStoredText(body.text, body.textUrl)
  const wantsHtml = hasContent(body.html, body.htmlUrl)
  if (!wantsHtml && !hasContent(body.text, body.textUrl)) {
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

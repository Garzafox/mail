import { useMemo, useState, useSyncExternalStore } from 'react'
import { Button } from 'react-aria-components/Button'
import { cssClass } from '../../global/cssClass.ts'
import styles from './MessageBody.module.css'
import { frameDocument, sanitizeHtml, SANDBOX } from './sanitizeHtml.ts'

const c = (name: string) => cssClass(styles, name)

const noSubscribe = () => () => undefined

function useIsClient(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  )
}

export default function HtmlFrame({ html }: Readonly<{ html: string }>) {
  const client = useIsClient()
  const [loadImages, setLoadImages] = useState(false)
  const sanitized = useMemo(
    () => (client ? sanitizeHtml(html, loadImages) : null),
    [client, html, loadImages],
  )
  if (sanitized === null) {
    return (
      <p role="status" className={c('note')}>
        Loading message
      </p>
    )
  }
  return (
    <div className={c('html')}>
      {sanitized.blockedImages > 0 ? (
        <div className={c('notice')}>
          <p className={c('noticeText')}>
            This message has {String(sanitized.blockedImages)} remote image
            {sanitized.blockedImages === 1 ? '' : 's'}. The app blocked them.
          </p>
          <Button
            className={c('button')}
            onPress={() => {
              setLoadImages(true)
            }}
          >
            Load images
          </Button>
        </div>
      ) : null}
      <iframe
        className={c('frame')}
        title="Message content"
        sandbox={SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={frameDocument(sanitized, loadImages)}
      />
    </div>
  )
}

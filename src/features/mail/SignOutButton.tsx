import { useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './SignOutButton.module.css'

const c = (name: string) => cssClass(styles, name)

export const SIGN_OUT_FAILED_MESSAGE = 'Sign-out failed. Try again in one minute.'

type Props = Readonly<{ onSignOut: () => Promise<unknown> }>

export function SignOutButton({ onSignOut }: Props) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const start = () => {
    setPending(true)
    setFailed(false)
    onSignOut().catch(() => {
      setFailed(true)
      setPending(false)
    })
  }
  return (
    <div>
      <button type="button" className={c('button')} onClick={start} disabled={pending}>
        Sign out
      </button>
      {failed ? (
        <p role="alert" className={c('error')}>
          {SIGN_OUT_FAILED_MESSAGE}
        </p>
      ) : null}
    </div>
  )
}

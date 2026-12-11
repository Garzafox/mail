import { useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './SignIn.module.css'

const c = (name: string) => cssClass(styles, name)

export const REFUSAL_MESSAGE = 'Sign-in failed. This account cannot use this app.'
export const START_FAILED_MESSAGE = 'Sign-in could not start. Try again in one minute.'

type Props = Readonly<{ refused: boolean; onSignIn: () => Promise<unknown> }>

export function SignInPanel({ refused, onSignIn }: Props) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const start = () => {
    setPending(true)
    setFailed(false)
    onSignIn().catch(() => {
      setFailed(true)
      setPending(false)
    })
  }
  const message = failed ? START_FAILED_MESSAGE : refused ? REFUSAL_MESSAGE : null
  return (
    <section className={c('panel')} aria-labelledby="sign-in-title">
      <h1 id="sign-in-title" className={c('title')}>
        Sign in to Mail
      </h1>
      <p className={c('text')}>Use the Google account of the owner of this mailbox.</p>
      {message !== null && (
        <p className={c('error')} role="alert">
          {message}
        </p>
      )}
      <button type="button" className={c('button')} onClick={start} disabled={pending}>
        {pending ? 'Opening Google' : 'Sign in with Google'}
      </button>
    </section>
  )
}

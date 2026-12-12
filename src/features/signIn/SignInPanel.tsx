import { useState } from 'react'
import { cssClass } from '../../global/cssClass.ts'
import styles from './SignIn.module.css'

const c = (name: string) => cssClass(styles, name)

export const REFUSAL_MESSAGE = 'Sign-in failed. This account cannot use this app.'
export const START_FAILED_MESSAGE = 'Sign-in could not start. Try again in one minute.'

export const FAKE_SIGN_IN_LABEL = 'Sign in with the local test account'

type Props = Readonly<{
  refused: boolean
  onSignIn: () => Promise<unknown>
  onFakeSignIn?: (() => Promise<unknown>) | undefined
}>

export function SignInPanel({ refused, onSignIn, onFakeSignIn }: Props) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = (action: () => Promise<unknown>) => {
    setPending(true)
    setFailed(false)
    action().catch(() => {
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
      <button
        type="button"
        className={c('button')}
        onClick={() => {
          run(onSignIn)
        }}
        disabled={pending}
      >
        {pending ? 'Opening Google' : 'Sign in with Google'}
      </button>
      {onFakeSignIn !== undefined && (
        <button
          type="button"
          className={c('button')}
          onClick={() => {
            run(onFakeSignIn)
          }}
          disabled={pending}
        >
          {FAKE_SIGN_IN_LABEL}
        </button>
      )}
    </section>
  )
}

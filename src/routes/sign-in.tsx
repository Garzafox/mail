import { createFileRoute, redirect } from '@tanstack/react-router'
import { SignInPanel } from '../features/signIn/index.ts'
import { fakeSignIn, signInWithGoogle } from '../global/authClient.ts'
import { clientEnv } from '../global/env.ts'

type Search = Readonly<{ error?: true }>

export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): Search =>
    search['error'] === undefined ? {} : { error: true },
  beforeLoad: ({ context }) => {
    if (context.token !== null)
      redirect({ to: '/mail/$folder/{-$threadId}', params: { folder: 'inbox' }, throw: true })
  },
  head: () => ({ meta: [{ title: 'Sign in to Mail' }, { name: 'robots', content: 'noindex' }] }),
  component: SignInPage,
})

function SignInPage() {
  const { error } = Route.useSearch()
  return (
    <SignInPanel
      refused={error === true}
      onSignIn={() => signInWithGoogle()}
      onFakeSignIn={clientEnv.fakeLogin ? () => fakeSignIn() : undefined}
    />
  )
}

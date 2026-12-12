import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authed/')({
  beforeLoad: () => {
    redirect({ to: '/mail/$folder/{-$threadId}', params: { folder: 'inbox' }, throw: true })
  },
})

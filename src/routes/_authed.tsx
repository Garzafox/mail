import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { SIGN_IN_PATH } from '../global/authClient.ts'

export const Route = createFileRoute('/_authed')({
  beforeLoad: ({ context }) => {
    if (context.token === null) redirect({ to: SIGN_IN_PATH, throw: true })
  },
  component: Outlet,
})

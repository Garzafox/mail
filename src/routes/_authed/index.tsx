import { createFileRoute } from '@tanstack/react-router'
import { GreetingPanel, useGreeting } from '../../features/hello/index.ts'

export const Route = createFileRoute('/_authed/')({ component: HomePage })

function HomePage() {
  const state = useGreeting()
  return (
    <>
      <h1>Project template</h1>
      <p className="muted">One route and one Convex query. Replace this page.</p>
      <GreetingPanel state={state} />
    </>
  )
}

export type GreetingState =
  { status: 'offline' } | { status: 'loading' } | { status: 'ready'; message: string }

export function GreetingPanel({ state }: { state: GreetingState }) {
  return (
    <section className="status" aria-labelledby="greeting-title">
      <h2 id="greeting-title">Backend greeting</h2>
      {state.status === 'ready' && <p>{state.message}</p>}
      {state.status === 'loading' && <p role="status">Loading</p>}
      {state.status === 'offline' && (
        <p className="muted">Set VITE_CONVEX_URL to read the greeting from Convex.</p>
      )}
    </section>
  )
}

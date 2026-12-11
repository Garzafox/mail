import { createFileRoute } from '@tanstack/react-router'
import { SpikePanel } from '../features/spike/index.ts'

export const Route = createFileRoute('/spike')({
  head: () => ({ meta: [{ title: 'Widget spike' }, { name: 'robots', content: 'noindex' }] }),
  component: SpikePage,
})

function SpikePage() {
  return (
    <>
      <h1>Widget spike</h1>
      <p className="muted">A list and a dialog from React Aria Components. Fake data only.</p>
      <SpikePanel />
    </>
  )
}

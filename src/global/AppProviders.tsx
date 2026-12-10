import { ConvexProvider } from 'convex/react'
import type { ReactNode } from 'react'
import { createConvexClient } from './convexClient.ts'
import { clientEnv } from './env.ts'

const client = createConvexClient(clientEnv.convexUrl)

export function AppProviders({ children }: { children: ReactNode }) {
  return client ? <ConvexProvider client={client}>{children}</ConvexProvider> : children
}

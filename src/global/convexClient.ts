import { ConvexReactClient } from 'convex/react'

export function createConvexClient(url: string | undefined): ConvexReactClient | undefined {
  return url ? new ConvexReactClient(url) : undefined
}

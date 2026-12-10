import { useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { clientEnv } from '../../global/env.ts'
import type { GreetingState } from './GreetingPanel.tsx'

export function useConnectedGreeting(): GreetingState {
  const message = useQuery(api.hello.greeting, {})
  return message === undefined ? { status: 'loading' } : { status: 'ready', message }
}

export function useOfflineGreeting(): GreetingState {
  return { status: 'offline' }
}

export const useGreeting = clientEnv.convexUrl ? useConnectedGreeting : useOfflineGreeting

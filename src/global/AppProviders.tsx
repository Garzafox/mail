import { ConvexProviderWithAuth } from 'convex/react'
import { type ReactNode, useCallback, useMemo } from 'react'
import { fetchConvexToken } from './authClient.ts'
import { createConvexClient } from './convexClient.ts'
import { clientEnv } from './env.ts'

const client = createConvexClient(clientEnv.convexUrl)

type Props = Readonly<{ children: ReactNode; initialToken?: string | null }>

type TokenRequest = Readonly<{ forceRefreshToken: boolean }>

export function makeUseAuth(initialToken: string | null, fetchToken = fetchConvexToken) {
  return function useAuth() {
    const fetchAccessToken = useCallback(
      ({ forceRefreshToken }: TokenRequest) =>
        !forceRefreshToken && initialToken !== null ? Promise.resolve(initialToken) : fetchToken(),
      [],
    )
    return { isLoading: false, isAuthenticated: initialToken !== null, fetchAccessToken }
  }
}

export function AppProviders({ children, initialToken = null }: Props) {
  const useAuth = useMemo(() => makeUseAuth(initialToken), [initialToken])
  if (!client) return children
  return (
    <ConvexProviderWithAuth client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithAuth>
  )
}

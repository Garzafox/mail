import { createContext, useContext } from 'react'
import { fetchConvexToken } from '../../global/authClient.ts'

export type TokenGetter = () => Promise<string | null>

export const AuthTokenContext = createContext<TokenGetter>(() => fetchConvexToken())

export function useTokenGetter(): TokenGetter {
  return useContext(AuthTokenContext)
}

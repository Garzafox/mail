import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { readToken } from './authServer.ts'

export class UnauthenticatedError extends Error {
  constructor() {
    super('UNAUTHENTICATED')
    this.name = 'UnauthenticatedError'
  }
}

export async function requireToken(read: () => Promise<string | null> = readToken) {
  const value = await read()
  if (value === null) throw new UnauthenticatedError()
  return value
}

export const authMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) =>
  next({ context: { token: await requireToken() } }),
)

export const getAuthToken = createServerFn({ method: 'GET' }).handler(() => readToken())

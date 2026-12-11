import { createStart } from '@tanstack/react-start'
import { originMiddleware } from './global/origin.ts'
import { securityMiddleware } from './global/security.ts'

declare module '@tanstack/react-start' {
  interface Register {
    server: { requestContext: { nonce: string | undefined } }
  }
}

export const startInstance = createStart(() => ({
  requestMiddleware: [securityMiddleware, originMiddleware],
}))

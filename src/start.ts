import { createStart } from '@tanstack/react-start'
import { securityMiddleware } from './global/security.ts'

declare module '@tanstack/react-start' {
  interface Register {
    server: { requestContext: { nonce: string | undefined } }
  }
}

export const startInstance = createStart(() => ({ requestMiddleware: [securityMiddleware] }))

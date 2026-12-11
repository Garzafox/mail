import { createFileRoute } from '@tanstack/react-router'
import { proxyAuth } from '../../../global/authServer.ts'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => proxyAuth(request),
      POST: ({ request }) => proxyAuth(request),
    },
  },
})

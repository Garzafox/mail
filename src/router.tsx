import { createRouter, type RouterHistory } from '@tanstack/react-router'
import { getGlobalStartContext } from '@tanstack/react-start'
import { routeTree } from './routeTree.gen.ts'

type RouterOptions = Readonly<{ history?: RouterHistory; nonce?: string | undefined }>

export function createAppRouter({ history, nonce }: RouterOptions = {}) {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    ...(nonce === undefined ? {} : { ssr: { nonce } }),
    ...(history ? { history } : {}),
  })
}

export function getRouter() {
  return createAppRouter({ nonce: getGlobalStartContext()?.nonce })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}

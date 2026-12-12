import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { HydrationMarker } from '../global/HydrationMarker.tsx'
import { AppProviders } from '../global/AppProviders.tsx'
import { getAuthToken } from '../global/session.ts'
import { UpdateToast } from '../features/updateToast/index.ts'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Mail' },
      { id: 'react-aria-pressable-style', name: 'react-aria-pressable-style' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  beforeLoad: async () => ({ token: await getAuthToken() }),
  shellComponent: RootDocument,
  component: RootLayout,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootLayout() {
  const { token } = Route.useRouteContext()
  return (
    <AppProviders initialToken={token}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <main id="main">
        <Outlet />
      </main>
      <UpdateToast />
      <HydrationMarker />
    </AppProviders>
  )
}

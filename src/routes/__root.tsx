import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AppProviders } from '../global/AppProviders.tsx'
import { UpdateToast } from '../features/updateToast/index.ts'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Project template' },
      { id: 'react-aria-pressable-style', name: 'react-aria-pressable-style' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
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
  return (
    <AppProviders>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <main id="main">
        <Outlet />
      </main>
      <UpdateToast />
    </AppProviders>
  )
}

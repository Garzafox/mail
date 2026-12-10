import { Outlet, createRootRoute } from '@tanstack/react-router'
import { UpdateToast } from '../features/updateToast/index.ts'

export const Route = createRootRoute({ component: RootLayout })

function RootLayout() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <main id="main">
        <Outlet />
      </main>
      <UpdateToast />
    </>
  )
}

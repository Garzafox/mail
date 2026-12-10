import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppProviders } from './global/AppProviders.tsx'
import { createAppRouter } from './router.ts'
import './styles.css'

const container = document.getElementById('root')
if (!container) throw new Error('The root element is missing from index.html.')

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={createAppRouter()} />
    </AppProviders>
  </StrictMode>,
)

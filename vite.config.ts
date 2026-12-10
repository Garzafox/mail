import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { staticRouteRules } from './server/headers.ts'

export default defineConfig({
  plugins: [
    tanstackStart(),
    nitro({
      preset: 'node-server',
      serverDir: './server',
      routeRules: staticRouteRules(),
    }),
    react(),
  ],
  resolve: { alias: { '#convex': new URL('./convex', import.meta.url).pathname } },
  server: { port: 5173, strictPort: true },
})

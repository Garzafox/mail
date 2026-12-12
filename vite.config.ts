import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { staticRouteRules } from './server/headers.ts'
import { assertFakeLoginBuild } from './src/global/fakeLoginGuard.ts'

export function fakeLoginGuard(): Plugin {
  return {
    name: 'fake-login-guard',
    config: (_config, { mode }) => {
      assertFakeLoginBuild(loadEnv(mode, process.cwd(), ['VITE_', 'APP_ENV']))
    },
  }
}

export default defineConfig({
  plugins: [
    fakeLoginGuard(),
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

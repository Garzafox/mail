import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env['E2E_FLOW_PORT'] ?? 4174)
const chromiumPath = process.env['E2E_CHROMIUM_PATH']

export default defineConfig({
  testDir: 'e2e/flow',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${String(port)}`, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
      },
    },
  ],
  webServer: {
    command: `PORT=${String(port)} APP_ENV=ci node .output/server/index.mjs`,
    url: `http://localhost:${String(port)}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})

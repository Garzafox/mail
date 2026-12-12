import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env['E2E_PORT'] ?? 4173)
const chromiumPath = process.env['E2E_CHROMIUM_PATH']
const prebuilt = Boolean(process.env['E2E_NO_BUILD'])
const commit = 'e2e0000000000000000000000000000000000000'

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'flow/**',
  fullyParallel: true,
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
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `${prebuilt ? '' : 'pnpm run build && '}PORT=${String(port)} APP_ENV=ci SOURCE_COMMIT=${commit} node .output/server/index.mjs`,
    url: `http://localhost:${String(port)}/healthz`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
})

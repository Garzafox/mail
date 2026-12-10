import { expect, test } from '@playwright/test'

test('the home page renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Project template' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Backend greeting' })).toBeVisible()
})

test('the server reports health and sends security headers', async ({ request }) => {
  const health = await request.get('/healthz')
  expect(health.ok()).toBe(true)
  expect(await health.json()).toMatchObject({ status: 'ok' })
  const page = await request.get('/')
  expect(page.headers()['content-security-policy']).toContain("default-src 'self'")
  expect(page.headers()['x-content-type-options']).toBe('nosniff')
})

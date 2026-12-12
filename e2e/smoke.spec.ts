import { expect, test } from '@playwright/test'

const COMMIT = 'e2e0000000000000000000000000000000000000'

test('a signed-out visitor goes from the home page to the sign-in page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Mail' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled()
})

test('a build without the local switch has no fake login', async ({ page, request }) => {
  await page.goto('/sign-in')
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  await expect(page.getByRole('button', { name: /local test account/ })).toHaveCount(0)
  const response = await request.post('/api/auth/fake-login', {
    headers: { origin: new URL(page.url()).origin, 'content-type': 'application/json' },
    data: {},
  })
  expect(response.status()).toBe(404)
})

test('the server sends a signed-out visitor to the sign-in page', async ({ request }) => {
  const response = await request.get('/', { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect(response.headers()['location']).toMatch(/\/sign-in$/)
})

test('the server sends a signed-out visitor from compose to the sign-in page', async ({
  request,
}) => {
  const response = await request.get('/compose?reply=abc&mode=replyAll', { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect(response.headers()['location']).toMatch(/\/sign-in$/)
})

test('a refused sign-in shows a generic message', async ({ page }) => {
  await page.goto('/sign-in?error=access_denied')
  await expect(page.getByRole('alert')).toHaveText(
    'Sign-in failed. This account cannot use this app.',
  )
})

test('a state-changing request from another origin is refused', async ({ request }) => {
  const response = await request.post('/api/auth/sign-in/social', {
    headers: { origin: 'https://evil.example.test', 'content-type': 'application/json' },
    data: { provider: 'google', callbackURL: '/' },
  })
  expect(response.status()).toBe(403)
})

test('the page runs with no Content Security Policy violation', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `CSP ${event.violatedDirective} blocked ${event.blockedURI} at ${event.sourceFile}`,
      )
    })
  })
  await page.goto('/sign-in')
  await expect(page.getByRole('heading', { name: 'Sign in to Mail' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(problems).toEqual([])
})

test('/healthz returns the commit of the build', async ({ request }) => {
  const response = await request.get('/healthz')
  expect(response.ok()).toBe(true)
  expect(response.headers()['cache-control']).toBe('no-store')
  expect(await response.json()).toEqual({ status: 'ok', sha: COMMIT, env: 'ci' })
})

test('the root route sends the security headers and a strict CSP', async ({ request }) => {
  const headers = (await request.get('/')).headers()
  expect(headers['cache-control']).toBe('private, no-store')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['strict-transport-security']).toMatch(/max-age=\d{8,}/)
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(headers['permissions-policy']).toContain('camera=()')
  expect(headers['cross-origin-opener-policy']).toBe('same-origin')
  expect(headers['cross-origin-resource-policy']).toBe('same-origin')
  const csp = headers['content-security-policy'] ?? ''
  expect(csp).toContain("default-src 'self'")
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).toContain("object-src 'none'")
  expect(csp).not.toContain('unsafe-eval')
  expect(csp).not.toContain('unsafe-inline')
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]{20,}'/)
  expect(headers['content-security-policy-report-only']).toBeUndefined()
})

test('each response has its own nonce and each inline script carries it', async ({ request }) => {
  const nonceOf = (csp = '') => /'nonce-([^']+)'/.exec(csp)?.[1]
  const first = await request.get('/')
  const second = await request.get('/')
  const nonce = nonceOf(first.headers()['content-security-policy'])
  expect(nonce).toBeTruthy()
  expect(nonce).not.toBe(nonceOf(second.headers()['content-security-policy']))
  const scripts = (await first.text()).match(/<script\b[^>]*>/g) ?? []
  expect(scripts.length).toBeGreaterThan(0)
  for (const tag of scripts) expect(tag).toContain(`nonce="${nonce ?? ''}"`)
})

test('a built asset is immutable and has the security headers', async ({ request, page }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="stylesheet"]').first().getAttribute('href')
  const response = await request.get(href ?? '/missing')
  expect(response.ok()).toBe(true)
  expect(response.headers()['cache-control']).toContain('immutable')
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})

test('static files have a charset and a path outside the public folder is refused', async ({
  request,
  page,
}) => {
  await page.goto('/')
  const href = await page.locator('link[rel="stylesheet"]').first().getAttribute('href')
  const css = await request.get(href ?? '/missing')
  expect(css.headers()['content-type']).toContain('charset=utf-8')
  const escape = await request.get('/assets/..%2f..%2fnitro.json')
  expect(escape.status()).not.toBe(200)
})

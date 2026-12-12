import { expect, test, type Page } from '@playwright/test'

const MIN_TARGET = 44
const HOSTILE = '/sample/mail/inbox/t4%40example.test'
const REPORT = '/sample/mail/inbox/t2%40example.test'
const PROBE_BLOCKED = "Blocked script execution in 'about:srcdoc'"
const WEBKIT_SANITIZER_PARSE_NOISE = [
  "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.",
  'CSP style-src-attr blocked inline',
]

function watchProblems(page: Page, ignored: readonly string[] = []): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' && !text.startsWith(PROBE_BLOCKED) && !ignored.includes(text)) {
      problems.push(text)
    }
  })
  page.on('pageerror', (error) => problems.push(error.message))
  return problems
}

async function reportCsp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP ${event.violatedDirective} blocked ${event.blockedURI}`)
    })
  })
}

test('the inbox list runs with no Content Security Policy violation', async ({ page }) => {
  const problems = watchProblems(page)
  await reportCsp(page)
  await page.goto('/sample/mail/inbox')
  await expect(page.getByRole('listbox', { name: 'Inbox messages' })).toBeVisible()
  await page.getByRole('option').first().click()
  await expect(page.getByRole('heading', { level: 2, name: 'Lunch on Friday' })).toBeVisible()
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByText('Moved to the archive.')).toBeVisible()
  await expect(page.getByRole('option')).toHaveCount(4)
  await page.waitForLoadState('networkidle')
  expect(problems).toEqual([])
})

test('a message with HTML runs with no violation in the page and stays inert', async ({
  page,
}, testInfo) => {
  const problems = watchProblems(
    page,
    testInfo.project.name === 'webkit' ? WEBKIT_SANITIZER_PARSE_NOISE : [],
  )
  await reportCsp(page)
  const requested: string[] = []
  page.on('request', (request) => requested.push(request.url()))
  await page.goto(HOSTILE)
  const frame = page.frameLocator('iframe[title="Message content"]')
  await expect(frame.getByRole('heading', { name: 'Your weekly digest' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(problems).toEqual([])
  expect(requested.filter((url) => !url.startsWith('http://localhost'))).toEqual([])
  await expect(page.locator('iframe[title="Message content"]')).toHaveAttribute(
    'sandbox',
    'allow-popups allow-popups-to-escape-sandbox',
  )
  expect(
    await frame.locator('script, iframe, form, input, meta[http-equiv="refresh"]').count(),
  ).toBe(0)
  expect(await frame.locator('img[src]').count()).toBe(0)
  await expect(frame.getByRole('link', { name: 'visit the shop' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  )
})

test('the page sends the frame stylesheet hash and allows images only over https', async ({
  request,
}) => {
  const csp = (await request.get(HOSTILE)).headers()['content-security-policy'] ?? ''
  expect(csp).toMatch(/style-src 'self' 'sha256-[A-Za-z0-9+/]{43}='/)
  expect(csp).toContain("img-src 'self' data: https:")
  expect(csp).not.toContain('unsafe-inline')
  expect(csp).not.toMatch(/script-src[^;]*https:/)
})

test('the owner loads remote images for one message and the frame asks for them', async ({
  page,
}) => {
  await page.route('https://images.example.test/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
    }),
  )
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto(REPORT)
  await expect(page.getByText(/1 remote image/)).toBeVisible()
  expect(asked.filter((url) => url.includes('images.example.test'))).toEqual([])
  await page.getByRole('button', { name: 'Load images' }).click()
  await expect
    .poll(() => asked.filter((url) => url.includes('images.example.test')).length)
    .toBeGreaterThan(0)
})

async function openHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.locator('html[data-hydrated]')).toBeAttached()
}

test('the list works with the keyboard', async ({ page }) => {
  await openHydrated(page, '/sample/mail/inbox')
  const options = page.getByRole('option')
  await expect(options).toHaveCount(5)
  await options.first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(options.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('heading', { level: 2, name: 'Draft of the quarterly report' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/sample\/mail\/inbox\/t2%40example\.test$/)
})

test('a folder link, delete and move back work', async ({ page }) => {
  await page.goto('/sample/mail/inbox/t3%40example.test')
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText(/Moved to the trash/)).toBeVisible()
  await page.getByRole('link', { name: 'Trash' }).click()
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.getByRole('option').click()
  await page.getByRole('button', { name: 'Move back' }).click()
  await expect(page).toHaveURL(/\/sample\/mail\/trash$/)
})

test('an unknown folder shows a clear text', async ({ page }) => {
  await page.goto('/sample/mail/spam')
  await expect(page.getByText(/does not exist/i)).toBeVisible()
})

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  for (const path of ['/sample/mail/inbox', REPORT, HOSTILE]) {
    test(`${path} does not scroll sideways and its targets are 44 px high`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('navigation', { name: 'Folders' })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
      )
      expect(fits).toBe(true)
      const heights = await page
        .locator('a:visible, button:visible:not([tabindex="-1"]), [role="option"]:visible')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
      expect(heights.length).toBeGreaterThan(3)
      for (const height of heights) expect(height).toBeGreaterThanOrEqual(MIN_TARGET)
    })
  }

  test('the list and the conversation take turns on a phone', async ({ page }) => {
    await page.goto('/sample/mail/inbox')
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.getByRole('option').first().click()
    await expect(page.getByRole('listbox')).toBeHidden()
    await page.getByRole('link', { name: 'Back to inbox' }).click()
    await expect(page.getByRole('listbox')).toBeVisible()
  })
})

test('the Sign out button works with the keyboard and goes to the sign-in page', async ({
  page,
}) => {
  let signOutRequests = 0
  await page.route('**/api/auth/sign-out', async (route) => {
    signOutRequests += 1
    await route.fulfill({ json: { success: true } })
  })
  await openHydrated(page, '/sample/mail/inbox')
  const button = page.getByRole('button', { name: 'Sign out' })
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(signOutRequests).toBe(1)
})

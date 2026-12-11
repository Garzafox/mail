import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const SCHEMES = ['light', 'dark'] as const
const BLOCKING = ['serious', 'critical']
const MIN_TARGET = 44

for (const scheme of SCHEMES) {
  test(`the open dialog has no serious accessibility violation in ${scheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/spike')
    await page.getByRole('button', { name: 'Write a message' }).click()
    await expect(page.getByRole('dialog', { name: 'New message' })).toBeVisible()
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const blocking = results.violations.filter((v) => BLOCKING.includes(v.impact ?? ''))
    expect(blocking.map((v) => v.id)).toEqual([])
  })
}

test('the spike runs with no Content Security Policy violation', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP ${event.violatedDirective} blocked ${event.blockedURI}`)
    })
  })
  await page.goto('/spike')
  await page.getByRole('option').nth(1).click()
  await page.getByRole('button', { name: 'Write a message' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(problems).toEqual([])
})

test('the server HTML of the spike has no style attribute', async ({ request }) => {
  const html = await (await request.get('/spike')).text()
  expect(html).toContain('role="listbox"')
  expect(html).not.toMatch(/<[a-z]+\b[^>]*\sstyle="/)
})

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('the spike does not scroll sideways and its targets are 44 px high', async ({ page }) => {
    await page.goto('/spike')
    await page.getByRole('button', { name: 'Write a message' }).click()
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    )
    expect(fits).toBe(true)
    const heights = await page
      .locator('a, button:not([tabindex="-1"]), [role="option"]')
      .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height))
    expect(heights.length).toBeGreaterThan(3)
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(MIN_TARGET)
  })
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const ROUTES = ['/sign-in', '/sample/mail/inbox', '/sample/mail/inbox/t2%40example.test']
const SCHEMES = ['light', 'dark'] as const
const BLOCKING = ['serious', 'critical']
const MIN_TARGET = 44

for (const route of ROUTES) {
  for (const scheme of SCHEMES) {
    test(`no serious accessibility violation on ${route} in ${scheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(route)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const blocking = results.violations.filter((v) => BLOCKING.includes(v.impact ?? ''))
      expect(blocking.map((v) => v.id)).toEqual([])
    })
  }
}

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('the page does not scroll sideways', async ({ page }) => {
    await page.goto('/sign-in')
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    )
    expect(fits).toBe(true)
  })

  test('each link and button is at least 44 px high', async ({ page }) => {
    await page.goto('/sign-in')
    const heights = await page
      .locator('a, button')
      .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height))
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(MIN_TARGET)
  })
})

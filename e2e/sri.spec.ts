import { expect, test } from '@playwright/test'

/**
 * Subresource Integrity (issue #379). A compromised CDN or gateway edge could alter a bundled script.
 * The browser must refuse the altered copy, so the app must not start. The tampered copy is served
 * through a route so `dist/` stays untouched for the other suites.
 */
test.describe('subresource integrity', () => {
  test('app starts when the bundled scripts are served unmodified', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#root')).not.toBeEmpty()
  })

  test('app does not start when a bundled script is tampered with', async ({ page }) => {
    await page.route('**/assets/*.js', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: `${await response.text()}\nconsole.log('tampered')` })
    })
    await page.goto('/')
    await page.waitForLoadState('load')
    await expect(page.locator('#root')).toBeEmpty()
  })
})

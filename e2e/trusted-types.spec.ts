import { expect, test } from '@playwright/test'

/**
 * Trusted Types (issue #378). The preview server does not send `public/_headers`, so each document is
 * refetched with the report-only policy applied. Any Trusted Types violation the page reports fails the test.
 * Policy and rollout: docs/trusted-types.md.
 */
const POLICY = "require-trusted-types-for 'script'; trusted-types folder-qr-svg"

declare global {
  interface Window {
    __trustedTypesViolations?: string[]
  }
}

test.describe('trusted types', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue()
      const response = await route.fetch()
      await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy-report-only': POLICY } })
    })
    await page.addInitScript(() => {
      window.__trustedTypesViolations = []
      document.addEventListener('securitypolicyviolation', (event) => {
        if (event.violatedDirective.includes('trusted-types')) {
          window.__trustedTypesViolations?.push(`${event.violatedDirective}: ${event.sample}`)
        }
      })
    })
  })

  test('home renders with zero Trusted Types violations', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#root')).not.toBeEmpty()
    expect(await page.evaluate(() => window.__trustedTypesViolations)).toEqual([])
  })

  test('QR share dialog renders with zero Trusted Types violations', async ({ page }) => {
    await page.goto('/p/demo.folder')
    await page.getByRole('button', { name: 'Share / QR code' }).click()
    await expect(page.getByRole('img', { name: /QR code for/ })).toBeVisible()
    expect(await page.evaluate(() => window.__trustedTypesViolations)).toEqual([])
  })

  test('the policy is active: a string assigned to innerHTML is reported', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => {
      document.createElement('div').innerHTML = '<b>unwrapped</b>'
    })
    expect(await page.evaluate(() => window.__trustedTypesViolations)).toHaveLength(1)
  })
})

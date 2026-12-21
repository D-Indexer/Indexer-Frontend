import { expect, test } from '@playwright/test'

/**
 * Cross-origin isolation and Permissions-Policy (issue #380). Runs against `vite preview`, which
 * serves the same headers as `public/_headers`. Wallet flows use extension messaging, not popups,
 * so `same-origin` COOP does not affect them.
 */
test.describe('cross-origin isolation', () => {
  for (const path of ['/', '/templates', '/dashboard']) {
    test(`app route ${path} is cross-origin isolated`, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.headers()['cross-origin-opener-policy']).toBe('same-origin')
      expect(response?.headers()['cross-origin-embedder-policy']).toBe('credentialless')
      expect(response?.headers()['permissions-policy']).toContain('camera=()')
      expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(true)
    })
  }
})

import { expect, test } from '@playwright/test'

/**
 * Clickjacking guard (issue #381). A third-party page frames the dashboard; the framed app must
 * not offer any write action. The preview server does not send `frame-ancestors`, so this exercises
 * the runtime guard that covers hosts which cannot set headers (e.g. IPFS gateways).
 */
const ATTACKER_ORIGIN = 'https://attacker.example'

test.describe('framing', () => {
  test('dashboard framed from another origin disables write actions', async ({ page, baseURL }) => {
    await page.route(`${ATTACKER_ORIGIN}/**`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>Win a prize</title><iframe src="${baseURL}/dashboard" width="1000" height="800"></iframe>`,
      }),
    )
    await page.goto(`${ATTACKER_ORIGIN}/`)

    const framed = page.frameLocator('iframe')
    await expect(framed.getByText('Folder is open inside another site, so on-chain actions are disabled.')).toBeVisible()
    await expect(framed.getByRole('button', { name: /sign|claim|mint|update|submit/i })).toHaveCount(0)
  })
})

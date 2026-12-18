import { expect, test } from '@playwright/test'
import { launchWithFreighter } from './extension'
import { approveFreighterPopup, onboardFreighter } from './onboarding'

/**
 * Real-wallet E2E (issue #408): loads the pinned, checksum-verified Freighter extension into a
 * persistent Chromium context, onboards it with a CI-secret testnet mnemonic and runs
 * connect → claim → mint → public page verification against a live testnet deployment.
 *
 * Runs nightly and on Freighter dependency updates only (see `.github/workflows/e2e-freighter.yml`);
 * it is skipped when the secrets are absent so fork PRs and local runs never fail on it.
 */

const mnemonic = process.env.FREIGHTER_TESTNET_MNEMONIC ?? ''
const password = process.env.FREIGHTER_PASSWORD ?? ''
const baseURL = process.env.E2E_BASE_URL ?? ''
const enabled = Boolean(mnemonic && password && baseURL)

test.describe('real Freighter wallet', () => {
  test.skip(!enabled, 'FREIGHTER_TESTNET_MNEMONIC / FREIGHTER_PASSWORD / E2E_BASE_URL not set')

  test('connect → claim → mint → public page verification', async () => {
    test.setTimeout(10 * 60_000)
    const freighter = await launchWithFreighter()
    try {
      const { context, extensionId } = freighter
      await onboardFreighter(context, extensionId, mnemonic, password)

      const page = await context.newPage()
      await page.goto(`${baseURL}/dashboard`)
      await page.getByRole('button', { name: /connect freighter/i }).click()
      await approveFreighterPopup(context, extensionId)

      await expect(page.getByLabel('Connected wallet')).toBeVisible({ timeout: 60_000 })
      const address = (await page.getByLabel('Wallet address').innerText()).trim()
      expect(address).toMatch(/^G[A-Z2-7]{55}$/)

      // Claim a fresh folder name so repeated nightly runs never collide.
      const folderName = `e2e-${Date.now().toString(36)}`
      await page.getByLabel('Folder name').fill(folderName)
      await page.getByRole('button', { name: /claim/i }).click()
      await approveFreighterPopup(context, extensionId)
      await expect(page.getByText(/Folder claim confirmed on Stellar testnet/i)).toBeVisible({ timeout: 120_000 })

      // Mint the portfolio.
      await page.getByRole('button', { name: /mint/i }).click()
      await approveFreighterPopup(context, extensionId)
      await expect(page.getByText(/Portfolio mint confirmed on Stellar testnet/i)).toBeVisible({ timeout: 120_000 })

      // Public page verification.
      await page.goto(`${baseURL}/p/${folderName}.folder`)
      await expect(page.getByRole('complementary', { name: 'Verification' })).toContainText(/verified/i, {
        timeout: 120_000,
      })
    } finally {
      await freighter.close()
    }
  })
})

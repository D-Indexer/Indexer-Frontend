import type { BrowserContext, Page } from '@playwright/test'

/**
 * Scripts Freighter's onboarding with a testnet mnemonic so the extension is unlocked and
 * allowed to sign for the app under test. Selectors are intentionally loose (role + label
 * regexes) because Freighter's UI copy changes between minor versions; a bump of the pinned
 * extension in `pin.json` is the moment to re-check them.
 */

export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015'

const extensionPage = async (context: BrowserContext, extensionId: string): Promise<Page> => {
  const existing = context.pages().find((page) => page.url().includes(extensionId))
  if (existing) return existing
  const page = await context.newPage()
  await page.goto(`chrome-extension://${extensionId}/index.html`)
  return page
}

const clickIfVisible = async (page: Page, name: RegExp): Promise<boolean> => {
  const button = page.getByRole('button', { name }).first()
  if ((await button.count()) === 0) return false
  await button.click()
  return true
}

/**
 * Imports the mnemonic, sets a password and switches the extension to Testnet.
 * Idempotent: if the wallet is already unlocked and on Testnet this is a no-op.
 */
export const onboardFreighter = async (
  context: BrowserContext,
  extensionId: string,
  mnemonic: string,
  password: string,
): Promise<Page> => {
  if (!mnemonic.trim()) throw new Error('FREIGHTER_TESTNET_MNEMONIC is empty')
  const page = await extensionPage(context, extensionId)
  await page.waitForLoadState('domcontentloaded')

  // Welcome / import flow.
  await clickIfVisible(page, /import (an )?existing|import wallet|i already have/i)
  await clickIfVisible(page, /secret (recovery )?phrase|recovery phrase|import using/i)

  const phraseInput = page.getByRole('textbox').first()
  if ((await phraseInput.count()) > 0) {
    await phraseInput.fill(mnemonic.trim())
    await clickIfVisible(page, /continue|next|import/i)
  }

  // Password creation (two fields) — only present on a fresh profile.
  const passwordFields = page.locator('input[type="password"]')
  const passwordCount = await passwordFields.count()
  if (passwordCount > 0) {
    for (let index = 0; index < passwordCount; index += 1) {
      await passwordFields.nth(index).fill(password)
    }
    await clickIfVisible(page, /continue|next|confirm|create/i)
    await clickIfVisible(page, /got it|done|finish|start/i)
  }

  // Network: Testnet.
  await clickIfVisible(page, /settings|network/i)
  await clickIfVisible(page, /test ?net/i)
  await clickIfVisible(page, /save|done|back/i)

  return page
}

/** Approves the pending Freighter popup (connect or sign) if one is open. */
export const approveFreighterPopup = async (context: BrowserContext, extensionId: string): Promise<boolean> => {
  const popup = context.pages().find((page) => page.url().includes(extensionId) && page.url().includes('popup'))
  if (!popup) return false
  await popup.waitForLoadState('domcontentloaded')
  const approved = await clickIfVisible(popup, /connect|approve|sign|confirm|allow/i)
  if (approved) await popup.waitForEvent('close', { timeout: 15_000 }).catch(() => undefined)
  return approved
}

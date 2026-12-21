import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

/** Whether single-key keyboard shortcuts are enabled (users may disable them for a11y). */
export const singleKeyShortcutsEntry = createStorageEntry<boolean>('shortcuts.singleKey', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

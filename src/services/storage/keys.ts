import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

/** Window scroll offset of the Explore feed when the user left it, restored on back navigation. */
export const exploreScrollEntry = createStorageEntry<number>('explore.scrollY', {
  version: 1,
  validate: (value): value is number => typeof value === 'number' && Number.isFinite(value),
})

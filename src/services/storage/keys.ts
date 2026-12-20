import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

/** Unsaved portfolio draft. Never evicted by the cache budget policy. */
export const portfolioDraftEntry = createStorageEntry<Record<string, unknown>>('draft.portfolio', {
  version: 1,
  validate: (value): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value),
})

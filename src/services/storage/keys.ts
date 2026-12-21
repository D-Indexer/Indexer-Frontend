import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

/** WalletConnect v2 session topic, persisted so the session restores after reload. */
export const walletConnectSessionEntry = createStorageEntry<string>('wallet.walletconnect.topic', {
  version: 1,
  validate: (value): value is string => typeof value === 'string' && value.length > 0,
})

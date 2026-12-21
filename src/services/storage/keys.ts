import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

export interface WatchlistEntry {
  /** Folder name as shown in `/p/:folderName`. */
  folderName: string
  /** CID last seen by the user (or last acknowledged). */
  lastSeenCid: string | null
  /** Unix timestamp (ms) when the entry was added. */
  addedAt: number
  /** Unix timestamp (ms) of the last successful check. */
  checkedAt: number | null
}

const isWatchlistEntry = (value: unknown): value is WatchlistEntry => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<WatchlistEntry>
  return (
    typeof entry.folderName === 'string' &&
    entry.folderName.length > 0 &&
    (entry.lastSeenCid === null || typeof entry.lastSeenCid === 'string') &&
    typeof entry.addedAt === 'number' &&
    (entry.checkedAt === null || typeof entry.checkedAt === 'number')
  )
}

/** Local, account-free watchlist of public portfolios. */
export const watchlistEntry = createStorageEntry<WatchlistEntry[]>('watchlist', {
  version: 1,
  validate: (value): value is WatchlistEntry[] => Array.isArray(value) && value.every(isWatchlistEntry),
})

/** Whether the user explicitly opted in to browser notifications for watchlist updates. */
export const watchlistNotificationsEntry = createStorageEntry<boolean>('watchlist.notifications', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

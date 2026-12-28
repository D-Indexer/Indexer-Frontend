import { createStorageEntry } from './storage'

/** Whether the user asked to auto-reconnect their Freighter wallet. */
export const walletRememberedEntry = createStorageEntry<boolean>('wallet.connected', {
  version: 1,
  validate: (value): value is boolean => typeof value === 'boolean',
})

/** Opt-in idle auto-lock of wallet write capabilities on shared devices. */
export interface IdleLockSettings {
  enabled: boolean
  /** Idle period in minutes before writes lock. */
  timeoutMinutes: number
}

export const DEFAULT_IDLE_LOCK_SETTINGS: IdleLockSettings = { enabled: false, timeoutMinutes: 15 }

export const idleLockSettingsEntry = createStorageEntry<IdleLockSettings>('wallet.idleLock', {
  version: 1,
  validate: (value): value is IdleLockSettings =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { enabled?: unknown }).enabled === 'boolean' &&
    typeof (value as { timeoutMinutes?: unknown }).timeoutMinutes === 'number' &&
    (value as { timeoutMinutes: number }).timeoutMinutes > 0,
})

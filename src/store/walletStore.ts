import { create } from 'zustand'
import { freighterWallet, type WalletSnapshot } from '@/services/stellar/freighterWallet'
import { isTestnetPassphrase } from '@/services/stellar/network'
import { walletSync } from '@/services/stellar/walletSync'
import { DEFAULT_IDLE_LOCK_SETTINGS, idleLockSettingsEntry, type IdleLockSettings } from '@/services/storage/keys'

const REMEMBER_KEY = 'folder.wallet.connected'

const remember = (value: boolean) => {
  if (value) walletRememberedEntry.write(true)
  else walletRememberedEntry.clear()
}

const isRemembered = () => walletRememberedEntry.read() === true

export type WalletStatus = 'idle' | 'connecting' | 'connected' | 'restoring' | 'locked' | 'not_allowed' | 'not_installed'

interface WalletState {
  address: string | null
  error: string | null
  network: string | null
  networkPassphrase: string | null
  status: WalletStatus
  /** True when idle auto-lock has locked wallet write capabilities. */
  writesLocked: boolean
  idleLock: IdleLockSettings
  /** Number of in-flight write confirmations; the idle timer never locks while > 0. */
  inFlightWrites: number
  connect: () => Promise<void>
  disconnect: () => void
  restore: () => Promise<void>
  update: (snapshot: WalletSnapshot) => void
  applyRemote: (message: { type: 'disconnected' } | { type: 'connected' | 'changed'; snapshot: WalletSnapshot }) => void
  setIdleLock: (settings: IdleLockSettings) => void
  lockWrites: () => void
  /** Re-validates the wallet address/network and unlocks writes. Returns false when validation fails. */
  resumeWrites: () => Promise<boolean>
  beginWrite: () => void
  endWrite: () => void
}

const emptyWallet = { address: null, network: null, networkPassphrase: null }

const readIdleLock = (): IdleLockSettings => idleLockSettingsEntry.read() ?? DEFAULT_IDLE_LOCK_SETTINGS

export const useWalletStore = create<WalletState>((set, get) => ({
  ...emptyWallet,
  error: null,
  status: 'idle',
  writesLocked: false,
  idleLock: readIdleLock(),
  inFlightWrites: 0,

  connect: async () => {
    set({ status: 'connecting', error: null })
    try {
      const snapshot = await freighterWallet.connect()
      remember(true)
      set({ ...snapshot, status: 'connected', error: null }); walletSync.post({ type: 'connected', snapshot })
    } catch (error) {
      set({ ...emptyWallet, status: 'idle', error: error instanceof Error ? error.message : 'Could not connect the wallet.' })
    }
  },

  /** Freighter has no revoke API, so this forgets the address in-app and stops auto-reconnecting. */
  disconnect: () => {
    sep10Client.clear()
    remember(false)
    set({ ...emptyWallet, status: 'idle', error: null, writesLocked: false }); walletSync.post({ type: 'disconnected' })
  },

  restore: async () => {
    if (!isRemembered()) return
    set({ status: 'restoring', error: null })
    try {
      const snapshot = await freighterWallet.restore()
      if (snapshot) set({ ...snapshot, status: 'connected', error: null, writesLocked: false })
      else set({ ...emptyWallet, status: 'locked', error: 'Unlock Freighter to restore your wallet.' })
    } catch {
      // Silent: the user can still connect manually.
    }
  },

  update: (snapshot) => { set({ ...snapshot }); walletSync.post({ type: 'changed', snapshot }) },
  applyRemote: (message) => {
    if (message.type === 'disconnected') { remember(false); set({ ...emptyWallet, status: 'idle', error: null, writesLocked: false }) }
    else { remember(true); set({ ...message.snapshot, status: 'connected', error: null }) }
  },

  setIdleLock: (settings) => {
    idleLockSettingsEntry.write(settings)
    set({ idleLock: settings, writesLocked: settings.enabled ? get().writesLocked : false })
  },

  lockWrites: () => {
    const state = get()
    if (!state.idleLock.enabled || state.status !== 'connected' || state.inFlightWrites > 0) return
    set({ writesLocked: true })
  },

  resumeWrites: async () => {
    const state = get()
    if (state.status !== 'connected' || !state.address) return false
    try {
      const snapshot = await freighterWallet.restore()
      if (!snapshot || snapshot.address !== state.address) {
        set({ error: 'The wallet address changed. Reconnect your wallet to continue.' })
        return false
      }
      set({ ...snapshot, status: 'connected', error: null, writesLocked: false })
      return true
    } catch {
      set({ error: 'Could not re-validate your wallet. Try again.' })
      return false
    }
  },

  beginWrite: () => set((state) => ({ inFlightWrites: state.inFlightWrites + 1 })),
  endWrite: () => set((state) => ({ inFlightWrites: Math.max(0, state.inFlightWrites - 1) })),
}))

walletSync.listen((message) => useWalletStore.getState().applyRemote(message))

export const selectIsTestnet = (state: Pick<WalletState, 'networkPassphrase'>) =>
  isTestnetPassphrase(state.networkPassphrase)

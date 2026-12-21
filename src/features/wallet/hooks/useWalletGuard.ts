import { useNetworkStatus } from '@/hooks/useNetworkStatus'
import { isDemoMode } from '@/services/data/dataSourceFactory'
import { env } from '@/config/env'
import { NETWORKS } from '@/config/networks'
import { selectIsExpectedNetwork, useWalletStore } from '@/store'

export interface WalletGuard {
  address: string | null
  /** Why on-chain actions are blocked, or null when the wallet is ready. */
  blockedReason: string | null
  ready: boolean
}

/** Single source of truth for "can this user send a Folder transaction right now?". */
export const useWalletGuard = (): WalletGuard => {
  const address = useWalletStore((state) => state.address)
  const network = useWalletStore((state) => state.network)
  const status = useWalletStore((state) => state.status)
  const onExpectedNetwork = useWalletStore(selectIsExpectedNetwork)
  const { online } = useNetworkStatus()

  let blockedReason: string | null = null
  if (isDemoMode()) {
    blockedReason = 'Demo mode is on, so on-chain actions are disabled. Unset VITE_DEMO_MODE to use testnet.'
  } else if (!online) {
    blockedReason = 'You are offline. Reconnect to the internet to send on-chain actions.'
  } else if (status !== 'connected' || !address) {
    blockedReason = 'Connect your Freighter wallet to continue.'
  } else if (!onExpectedNetwork) {
    blockedReason = `Your wallet is on ${network ?? 'another network'}. Switch Freighter to ${NETWORKS[env.stellarNetwork].label} to continue.`
  }

  return { address, blockedReason, ready: blockedReason === null }
}

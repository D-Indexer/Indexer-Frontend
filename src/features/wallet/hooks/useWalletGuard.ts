import { useNetworkStatus } from '@/hooks/useNetworkStatus'
import { isDemoMode } from '@/services/data/dataSourceFactory'
import { selectIsTestnet, useWalletStore } from '@/store'

export interface WalletGuard {
  address: string | null
  /** Why on-chain actions are blocked, or null when the wallet is ready. */
  blockedReason: string | null
  ready: boolean
}

/**
 * True when the app is rendered inside another page's frame. Defence in depth against clickjacking for hosts that
 * cannot send `frame-ancestors` (e.g. IPFS gateways); see docs/configuration.md#framing-and-clickjacking.
 */
export const isFramed = (): boolean => typeof window !== 'undefined' && window.top !== window.self

export const FRAMED_BLOCK_REASON =
  'Folder is open inside another site, so on-chain actions are disabled. Open it directly in your browser to continue.'

/** Single source of truth for "can this user send a Folder transaction right now?". */
export const useWalletGuard = (): WalletGuard => {
  const address = useWalletStore((state) => state.address)
  const network = useWalletStore((state) => state.network)
  const status = useWalletStore((state) => state.status)
  const isTestnet = useWalletStore(selectIsTestnet)
  const { online } = useNetworkStatus()

  let blockedReason: string | null = null
  if (isFramed()) {
    blockedReason = FRAMED_BLOCK_REASON
  } else if (isDemoMode()) {
    blockedReason = 'Demo mode is on, so on-chain actions are disabled. Unset VITE_DEMO_MODE to use testnet.'
  } else if (!online) {
    blockedReason = 'You are offline. Reconnect to the internet to send on-chain actions.'
  } else if (status !== 'connected' || !address) {
    blockedReason = 'Connect your Freighter wallet to continue.'
  } else if (!isTestnet) {
    blockedReason = `Your wallet is on ${network ?? 'another network'}. Switch Freighter to Testnet to continue.`
  }

  return { address, blockedReason, ready: blockedReason === null }
}

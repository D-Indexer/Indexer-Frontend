import { env } from '@/config/env'
import { NETWORKS } from '@/config/networks'
import { explorerProviders, NoneExplorer, type ExplorerProvider } from './explorers'

/** Testnet passphrase. Proof bundles and fixtures are pinned to it regardless of the configured network. */
export const TESTNET_PASSPHRASE = NETWORKS.testnet.passphrase

/** Passphrase of the configured network (the network default, or a custom one on standalone). */
export const getNetworkPassphrase = () => env.stellarNetworkPassphrase

/**
 * Compares passphrases, not network names: a Freighter "custom network" pointing at a local Quickstart
 * matches the configured standalone passphrase even though Freighter reports its own name.
 */
export const isExpectedPassphrase = (passphrase: string | null | undefined) =>
  passphrase === getNetworkPassphrase()

export const getActiveExplorer = (): ExplorerProvider => {
  const selected = env.explorer || 'stellar.expert'
  return explorerProviders[selected] ?? explorerProviders['stellar.expert']
}

export const explorerLinks = {
  account: (address: string) => getActiveExplorer().account(address, env.stellarNetwork) ?? '',
  contract: (contractId: string) => getActiveExplorer().contract(contractId, env.stellarNetwork) ?? '',
  transaction: (hash: string) => getActiveExplorer().transaction(hash, env.stellarNetwork) ?? '',
  hasExplorer: () => !(getActiveExplorer() instanceof NoneExplorer),
}

/** `GABC…WXYZ` style shortening for addresses and hashes. Prefer the `Identifier` component in UI. */
export const shortenKey = (value: string, visible = 4) =>
  value.length <= visible * 2 + 1 ? value : `${value.slice(0, visible)}…${value.slice(-visible)}`

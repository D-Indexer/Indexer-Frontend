import { Address, xdr } from '@stellar/stellar-sdk'

/**
 * Shared derivation of the Soroban ledger key for a portfolio entry.
 *
 * Both the direct-state reads (`getOnChainPortfolio`) and the batched explore-card
 * verification derive keys through this module, so the two paths can never drift.
 */
export const portfolioLedgerKey = (contractId: string, owner: string): xdr.LedgerKey =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('portfolio'), new Address(owner).toScVal()]),
      durability: xdr.ContractDataDurability.persistent(),
    }),
  )

/** Recovers the owner address encoded in a portfolio ledger key, or null for unrelated keys. */
export const ownerFromLedgerKey = (key: xdr.LedgerKey): string | null => {
  try {
    const data = key.contractData()
    const parts = data.key().vec()
    if (!parts || parts.length !== 2) return null
    if (parts[0].switch().name !== 'scvSymbol' || parts[0].sym().toString() !== 'portfolio') return null
    return Address.fromScVal(parts[1]).toString()
  } catch {
    return null
  }
}

/** Maximum number of ledger keys Soroban RPC accepts in a single `getLedgerEntries` call. */
export const MAX_LEDGER_ENTRIES = 200

export type PortfolioVerificationStatus = 'verified' | 'stale' | 'missing'

export interface PortfolioVerification {
  owner: string
  status: PortfolioVerificationStatus
  onChainCid?: string
}

/** Extracts the `ipfs_cid` field from a contract-data entry value, or null when unreadable. */
export const cidFromContractData = (entry: xdr.LedgerEntryData | undefined): string | null => {
  if (!entry) return null
  try {
    const data = entry.contractData()
    const native = data.val().vec()
    if (!native) return null
    for (let i = 0; i + 1 < native.length; i += 2) {
      const key = native[i]
      if (key.switch().name === 'scvSymbol' && key.sym().toString() === 'ipfs_cid') {
        const value = native[i + 1]
        return value.switch().name === 'scvString' ? value.str().toString() : null
      }
    }
    return null
  } catch {
    return null
  }
}

/**
 * Compares on-chain CIDs with the CIDs the indexer reported for a page of cards.
 * Cards whose entry is absent are `missing`; cards whose CID differs are `stale`.
 */
export const comparePortfolioCids = (
  items: { owner: string; ipfsCid?: string }[],
  onChain: Map<string, string | null>,
): PortfolioVerification[] =>
  items.map((item) => {
    if (!onChain.has(item.owner)) return { owner: item.owner, status: 'missing' }
    const onChainCid = onChain.get(item.owner) ?? null
    if (onChainCid === null) return { owner: item.owner, status: 'missing' }
    if (item.ipfsCid && onChainCid !== item.ipfsCid) {
      return { owner: item.owner, status: 'stale', onChainCid }
    }
    return { owner: item.owner, status: 'verified', onChainCid }
  })

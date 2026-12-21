import { getDataSource } from '@/services/data/dataSourceFactory'
import type { FolderDataSource } from '@/services/data/types'
import { type AppError, toAppError } from '@/services/errors/appError'
import { err, ok, type Result } from '@/services/errors/result'
import { type PortfolioSignatureStatus, verifyPortfolioSignature } from '@/services/ipfs/portfolioSignature'
import type { Folder, PortfolioContent } from '@/types'

/** The on-chain read: `[isVerified, onChain]`, as returned by `verifyPortfolio` when it answers. */
type ChainRead = NonNullable<Awaited<ReturnType<FolderDataSource['verifyPortfolio']>>>

export type Verification =
  | { status: 'verified'; onChainCid: string; onChain: { ipfsCid: string; templateId: number; mintedAt: number } }
  | { status: 'not_minted' }
  | { status: 'unavailable'; reason: string }
  | { status: 'demo' }
  /** Content from the indexed CID is shown while the chain reads are still in flight. */
  | { status: 'verifying' }

export interface Divergence {
  field: 'ipfsCid' | 'templateId'
  indexed: string | number | null
  onChain: string | number
}

/** Everything the "How this was verified" panel shows, so a viewer can repeat the checks without this site. */
export interface VerificationFacts {
  contractId: string
  network: string
  owner: string
  onChainCid: string | null
  templateId: number | null
  /** Unix timestamp (seconds) recorded by the contract at mint time, when known. */
  mintedAt: number | null
  /** Whether the displayed content was fetched from IPFS by the on-chain CID. */
  contentLoaded: boolean
}

export interface PublicPortfolio {
  /** CID the content was loaded from: the on-chain one when the chain could be read. */
  cid: string | null
  content: PortfolioContent | null
  contentError: string | null
  /** True when the document was fetched but is not a valid portfolio (malformed content). */
  contentInvalid: boolean
  /** The owner's signature on the loaded content; `absent` when there is no content or no signature. */
  signature: PortfolioSignatureStatus
  folder: Folder
  /** Fields where the indexer disagrees with the chain; rendering uses the on-chain values. */
  divergence: Divergence[]
  templateId: number | null
  verification: Verification
  facts: VerificationFacts
}

/**
 * Resolves `<name>.folder` through the indexer, checks the owner's portfolio on-chain with
 * `verify_portfolio` / `get_portfolio`, and loads the content from IPFS by the on-chain CID.
 * The IPFS fetch for the indexed CID starts speculatively, in parallel with the chain reads; it is
 * only reused when the on-chain CID matches. `onProgress` receives a provisional result (marked
 * `verifying`, never `verified`) as soon as the indexed content has loaded.
 * Returns null when the folder does not exist.
 *
 * Framework-free so the public page and `scripts/verify.ts` share one verdict.
 */
const readPublicPortfolio = async (folderName: string): Promise<PublicPortfolio | null> => {
  const source = getDataSource()
  const folder = await source.getFolderByName(folderName)
  if (!folder) return null

  // Demo mode has no chain to check, so the chain read is skipped (null) rather than failed.
  const [indexed, chainResult] = await Promise.all([
    source.getPortfolio(folder.owner),
    source.isDemo
      ? Promise.resolve<Result<ChainRead> | null>(null)
      : source.verifyPortfolio(folder.owner).then(
          (chain): Result<ChainRead> => (chain ? ok(chain) : err({ kind: 'unknown', message: 'Unknown error' })),
          (error: unknown): Result<ChainRead> => err(toAppError(error)),
        ),
  ])

  let verification: Verification
  const divergence: Divergence[] = []
  let cid = indexed?.ipfsCid ?? null
  let templateId = indexed?.templateId ?? folder.templateId

  if (chainResult === null) {
    verification = { status: 'demo' }
  } else if (!chainResult.ok) {
    verification = { status: 'unavailable', reason: chainResult.error.message }
  } else {
    const [isVerified, onChain] = chainResult.value
    if (isVerified && onChain) {
      verification = { status: 'verified', onChainCid: onChain.ipfsCid, onChain }
      if (cid !== onChain.ipfsCid) divergence.push({ field: 'ipfsCid', indexed: cid, onChain: onChain.ipfsCid })
      if (templateId !== onChain.templateId) {
        divergence.push({ field: 'templateId', indexed: templateId, onChain: onChain.templateId })
      }
      cid = onChain.ipfsCid
      templateId = onChain.templateId
      if (divergence.length > 0) console.warn(`Indexer diverges from chain for ${folderName}`, divergence)
    } else {
      verification = { status: 'not_minted' }
    }
  }

  let content: PortfolioContent | null = null
  let contentError: string | null = null
  let contentInvalid = false
  if (cid) {
    const contentResult: Result<PortfolioContent> = await source
      .getPortfolioContent(cid)
      .then(ok, (error: unknown) => err(toAppError(error)))
    if (contentResult.ok) {
      content = contentResult.value
    } else {
      contentError = contentResult.error.message
      contentInvalid = contentResult.error.kind === 'ipfs' && contentResult.error.reason === 'invalid_shape'
    }
  }

  const signature = content ? await verifyPortfolioSignature(content, folder.owner) : 'absent'

  return { cid, content, contentError, divergence, folder, signature, templateId, verification }
}

/**
 * Result-returning entry point. Chain and content failures that still allow a partial view are
 * reported on the PublicPortfolio itself; `err` is returned only when the load as a whole fails.
 */
export const loadPublicPortfolio = async (folderName: string): Promise<Result<PublicPortfolio | null, AppError>> => {
  try {
    return ok(await readPublicPortfolio(folderName))
  } catch (error) {
    return err(toAppError(error))
  }
}

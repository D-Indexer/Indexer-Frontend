import { toApiError } from '@/services'
import type { FolderDataSource } from '@/services/data/types'
import { verdictFor } from '@/features/public-portfolio/verdict'
import type { Verification } from '@/features/public-portfolio/hooks/usePublicPortfolio'
import type { ParsedNameList } from './names'

/** One row to check. `error` is set for names rejected by the parser; those never reach the data source. */
export interface BulkEntry {
  input: string
  folder: string
  error: string | null
}

/** Valid names first, then rejected lines, as entries for `verifyBulk`. */
export const toBulkEntries = (parsed: ParsedNameList): BulkEntry[] => [
  ...parsed.names.map((folder) => ({ input: folder, folder, error: null })),
  ...parsed.rejected.map((rejected) => ({ input: rejected.input, folder: rejected.input, error: rejected.reason })),
]

/**
 * Parallel checks against the RPC pool and IPFS gateways. The pool has no rate budget of its own, so
 * this bound is what keeps a 500-name run from flooding the providers.
 */
export const BULK_VERIFY_CONCURRENCY = 4

export type FolderCheckStatus = Verification['status'] | 'not_found' | 'invalid'

/** The evidence and verdict for one folder name. Same verdict rule as the public page. */
export interface FolderCheck {
  status: FolderCheckStatus
  verified: boolean
  title: string
  detail: string
  owner: string | null
  cid: string | null
  templateId: number | null
  mintedAt: number | null
  contentError: string | null
  /** Latest ledger when the run started; null in demo mode or if it could not be read. */
  ledger: number | null
  checkedAt: string
}

export type BulkRowState = 'queued' | 'running' | 'done' | 'cancelled'

export interface BulkRow {
  entry: BulkEntry
  state: BulkRowState
  check: FolderCheck | null
}

const notChecked = (entry: BulkEntry, state: BulkRowState): BulkRow => ({ entry, state, check: null })

const checkEntry = async (entry: BulkEntry, source: FolderDataSource, ledger: number | null): Promise<FolderCheck> => {
  const checkedAt = new Date().toISOString()
  const base = { owner: null, cid: null, templateId: null, mintedAt: null, contentError: null, ledger, checkedAt }

  if (entry.error) {
    return { ...base, status: 'invalid', verified: false, title: 'Invalid folder name', detail: entry.error }
  }

  try {
    const folder = await source.getFolderByName(entry.folder)
    if (!folder) {
      return {
        ...base,
        status: 'not_found',
        verified: false,
        title: 'Folder not found',
        detail: 'No one has claimed this folder, or the indexer has not seen it yet.',
      }
    }

    if (source.isDemo) {
      const verdict = verdictFor({ status: 'demo' }, false)
      return { ...base, owner: folder.owner, ...verdict, status: verdict.status }
    }

    let verification: Verification
    let onChain: { ipfsCid: string; templateId: number; mintedAt: number } | null = null
    const chain = await source.verifyPortfolio(folder.owner)
    if (chain === null) {
      verification = { status: 'unavailable', reason: 'Unknown error' }
    } else if (chain[0] && chain[1]) {
      onChain = chain[1]
      verification = { status: 'verified', onChainCid: onChain.ipfsCid, onChain }
    } else {
      verification = { status: 'not_minted' }
    }

    // "Verified" also needs the on-chain CID's content, exactly as on the public page.
    let contentLoaded = false
    let contentError: string | null = null
    if (verification.status === 'verified') {
      try {
        await source.getPortfolioContent(verification.onChainCid)
        contentLoaded = true
      } catch (error) {
        contentError = toApiError(error).message
      }
    }

    const verdict = verdictFor(verification, contentLoaded)
    return {
      ...base,
      owner: folder.owner,
      cid: onChain?.ipfsCid ?? null,
      templateId: onChain?.templateId ?? null,
      mintedAt: onChain?.mintedAt ?? null,
      contentError,
      ...verdict,
    }
  } catch (error) {
    const verdict = verdictFor({ status: 'unavailable', reason: toApiError(error).message }, false)
    return { ...base, ...verdict }
  }
}

export interface VerifyBulkOptions {
  source: FolderDataSource
  concurrency?: number
  ledger?: number | null
  /** Stops starting new checks; checks already in flight finish, then the rest are marked `cancelled`. */
  signal?: AbortSignal
  onRow: (index: number, row: BulkRow) => void
}

/**
 * Verifies every entry with a bounded worker pool. Invalid names never reach the data source.
 * Calls `onRow` for each state change, so the UI can show per-row status and progress.
 */
export const verifyBulk = async (entries: BulkEntry[], options: VerifyBulkOptions): Promise<void> => {
  const concurrency = Math.max(1, Math.min(options.concurrency ?? BULK_VERIFY_CONCURRENCY, entries.length))
  const ledger = options.ledger ?? null
  const settled = entries.map(() => false)
  let next = 0

  const worker = async () => {
    while (!options.signal?.aborted && next < entries.length) {
      const index = next
      next += 1
      const entry = entries[index]
      options.onRow(index, notChecked(entry, 'running'))
      const check = await checkEntry(entry, options.source, ledger)
      settled[index] = true
      options.onRow(index, { entry, state: 'done', check })
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker))
  entries.forEach((entry, index) => {
    if (!settled[index]) options.onRow(index, notChecked(entry, 'cancelled'))
  })
}

import type { Verification } from '@/features/public-portfolio/hooks/usePublicPortfolio'

/** Verdicts the public page can produce, plus `not_found` when the indexer has no such folder. */
export type BulkVerdict = Verification['status'] | 'not_found'

/** Evidence for one folder: the verdict the public page shows, and the facts behind it. */
export interface VerificationReport {
  verdict: BulkVerdict
  verified: boolean
  title: string
  detail: string
  cid: string | null
  ledger: string
  contractId: string
  owner: string | null
  onChainCid: string | null
  templateId: number | null
  /** Unix timestamp (seconds) recorded by the contract at mint time, when known. */
  mintedAt: number | null
  contentLoaded: boolean
  /** ISO timestamp of when this folder was checked. */
  checkedAt: string
}

export type RowStatus = 'pending' | 'running' | 'done' | 'failed' | 'cancelled'

export interface BulkRow {
  name: string
  status: RowStatus
  report?: VerificationReport
  error?: string
}

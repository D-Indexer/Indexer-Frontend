import type { BulkRow, VerificationReport } from './types'

/** Folders checked at the same time. Keeps indexer, RPC and IPFS load bounded. */
export const DEFAULT_CONCURRENCY = 4
/** Folder checks started per second across all workers (see `createRateLimiter`). */
export const DEFAULT_RATE_PER_SECOND = 5

export interface BulkVerifyOptions {
  concurrency?: number
  /** Resolves when the next check may start; shared by all workers. */
  rateLimit?: () => Promise<void>
  signal?: AbortSignal
  /** Receives a snapshot of all rows after every change. */
  onUpdate?: (rows: BulkRow[]) => void
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Verifies each name with bounded concurrency. Cancelling stops new checks from starting; checks
 * already in flight finish, and every row that did not complete is marked `cancelled`.
 * `verify` is injected so the scheduler is framework-free and testable without a network.
 */
export const runBulkVerify = async (
  names: string[],
  verify: (name: string) => Promise<VerificationReport>,
  options: BulkVerifyOptions = {},
): Promise<BulkRow[]> => {
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const { signal, rateLimit, onUpdate } = options
  const rows: BulkRow[] = names.map((name) => ({ name, status: 'pending' }))
  const emit = () => onUpdate?.(rows.slice())
  const update = (index: number, patch: Partial<BulkRow>) => {
    rows[index] = { ...rows[index], ...patch }
    emit()
  }

  let nextIndex = 0
  const worker = async () => {
    while (nextIndex < rows.length) {
      const index = nextIndex
      nextIndex += 1
      if (signal?.aborted) {
        update(index, { status: 'cancelled' })
        continue
      }
      update(index, { status: 'running' })
      try {
        await rateLimit?.()
        if (signal?.aborted) {
          update(index, { status: 'cancelled' })
          continue
        }
        const report = await verify(rows[index].name)
        update(index, { status: 'done', report })
      } catch (error) {
        if (signal?.aborted) update(index, { status: 'cancelled' })
        else update(index, { status: 'failed', error: errorMessage(error) })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, () => worker()))
  return rows
}

export const isSettled = (row: BulkRow) => row.status === 'done' || row.status === 'failed' || row.status === 'cancelled'

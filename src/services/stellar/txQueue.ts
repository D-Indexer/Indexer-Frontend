/**
 * Per-address FIFO transaction queue that serializes writes within a tab.
 *
 * Each job runs only after the previous job for the same address has settled, and the job
 * callback receives a fresh `Account` loaded right before it runs so sequence numbers never
 * race. Jobs can be cancelled while still queued (before signing) via their AbortSignal.
 */

export class TxQueueCancelledError extends Error {
  constructor(message = 'Transaction cancelled before signing.') {
    super(message)
    this.name = 'TxQueueCancelledError'
  }
}

export interface TxQueueJob<T> {
  /** Position in the queue when the job was enqueued (1 = running next). */
  position: number
  /** Resolves with the job result, or rejects with TxQueueCancelledError / the job's error. */
  promise: Promise<T>
  /** Cancels the job if it has not started yet. No-op once running. */
  cancel: () => void
}

interface InternalJob {
  cancelled: boolean
  run: () => Promise<unknown>
  resolve: (value: unknown) => void
  reject: (reason: unknown) => void
  signal?: AbortSignal
  onAbort?: () => void
}

const queues = new Map<string, InternalJob[]>()
const running = new Set<string>()

const detachAbort = (job: InternalJob) => {
  if (job.signal && job.onAbort) job.signal.removeEventListener('abort', job.onAbort)
}

const pump = (address: string) => {
  if (running.has(address)) return
  const queue = queues.get(address)
  if (!queue || queue.length === 0) {
    queues.delete(address)
    return
  }
  const job = queue.shift()!
  if (job.cancelled) {
    detachAbort(job)
    job.reject(new TxQueueCancelledError())
    pump(address)
    return
  }
  running.add(address)
  detachAbort(job)
  void job
    .run()
    .then(job.resolve, job.reject)
    .finally(() => {
      running.delete(address)
      pump(address)
    })
}

/**
 * Enqueues `task` for `address`. `task` runs only after every earlier job for the same address
 * has settled, and receives a fresh `Account` loaded at that moment.
 */
export const enqueueTx = <T>(
  address: string,
  loadAccount: () => Promise<Account>,
  task: (account: Account) => Promise<T>,
  signal?: AbortSignal,
): TxQueueJob<T> => {
  const queue = queues.get(address) ?? []
  queues.set(address, queue)

  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  const job: InternalJob = {
    cancelled: false,
    signal,
    run: async () => {
      const account = await loadAccount()
      return task(account)
    },
    resolve: resolve as (value: unknown) => void,
    reject,
  }

  if (signal) {
    if (signal.aborted) {
      job.cancelled = true
    } else {
      job.onAbort = () => {
        job.cancelled = true
      }
      signal.addEventListener('abort', job.onAbort, { once: true })
    }
  }

  queue.push(job)
  const position = queue.length + (running.has(address) ? 1 : 0)
  pump(address)

  return {
    position,
    promise,
    cancel: () => {
      if (running.has(address) && queue[0] === job) return
      job.cancelled = true
      detachAbort(job)
    },
  }
}

/** Current queue length for an address (including the running job). */
export const queueLength = (address: string): number => {
  const queue = queues.get(address)
  return (queue?.length ?? 0) + (running.has(address) ? 1 : 0)
}

/** Test seam: clears all queues. */
export const resetTxQueues = () => {
  queues.clear()
  running.clear()
}

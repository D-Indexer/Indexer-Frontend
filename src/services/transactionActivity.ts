/**
 * Tracks Folder contract writes that are signed or submitted but not yet final. Anything that
 * would reload the page (version-skew recovery, issue #386) waits for this to go idle so an
 * in-flight transaction is never cut off by a reload.
 */

let inFlight = 0
const idleListeners = new Set<() => void>()

/** Marks the start of a transaction. Every call must be paired with `endTransaction` in a `finally`. */
export const beginTransaction = (): void => {
  inFlight += 1
}

/** Marks the end of a transaction and runs the idle listeners once none remain. */
export const endTransaction = (): void => {
  inFlight = Math.max(0, inFlight - 1)
  if (inFlight > 0) return
  const listeners = [...idleListeners]
  idleListeners.clear()
  listeners.forEach((listener) => listener())
}

export const isTransactionInFlight = (): boolean => inFlight > 0

/** Calls `listener` once, when no transaction is in flight (immediately if none is). Returns a cancel function. */
export const onTransactionsIdle = (listener: () => void): (() => void) => {
  if (inFlight === 0) {
    listener()
    return () => {}
  }
  idleListeners.add(listener)
  return () => {
    idleListeners.delete(listener)
  }
}

/** Test helper: resets the counter and drops pending listeners. */
export const resetTransactionActivity = (): void => {
  inFlight = 0
  idleListeners.clear()
}

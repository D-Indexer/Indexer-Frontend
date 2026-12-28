import { rpc } from '@stellar/stellar-sdk'
import { env } from '@/config/env'

/** Minimal surface of `rpc.Server` the ledger clock needs; keeps it unit-testable. */
export interface LedgerClockProvider {
  getLatestLedger: () => Promise<{ sequence: number; closeTime?: number }>
}

export interface LedgerClockOptions {
  /** How long a fetched ledger close time is trusted before it is refreshed. */
  ttlMs?: number
  /** Local clock, injectable so tests can simulate a skewed device. */
  localNow?: () => number
  /** Ledger close time used when the RPC cannot be reached. */
  fallbackCloseTime?: number
}

export interface NetworkTime {
  /** Ledger close time in seconds since the epoch (the network's notion of "now"). */
  closeTime: number
  /** Latest ledger sequence the close time came from, or null when it is a fallback. */
  sequence: number | null
  /** `localNow() - closeTime`, in seconds. Positive when the device clock runs fast. */
  skewSeconds: number
  /** True when the RPC could not be read and a cached/fallback close time was used. */
  stale: boolean
}

/** Ledger close time is ~5s behind the wall clock; keep a small safety margin for validity. */
export const LEDGER_CLOSE_MARGIN_SECONDS = 5

/** Default transaction validity window, in seconds, measured from the ledger close time. */
export const DEFAULT_TX_TIMEOUT_SECONDS = 120

/** Device clock skew above this many seconds is surfaced as a non-blocking warning. */
export const DEFAULT_SKEW_WARNING_SECONDS = 60

const defaultProvider = (): LedgerClockProvider | null => {
  const url = env.sorobanRpcUrls?.[0] ?? env.sorobanRpcUrl
  if (!url) return null
  return new rpc.Server(url, { allowHttp: url.startsWith('http://') }) as unknown as LedgerClockProvider
}

/**
 * Cached network clock derived from the latest ledger close time.
 *
 * Transaction validity (timebounds/ledgerbounds) must never come from the local clock: a device
 * whose clock is minutes off would otherwise build transactions that are already expired (or not
 * yet valid) on the network. `networkNow()` returns the ledger close time instead, and reports the
 * local skew so the UI can warn without blocking.
 */
export const createLedgerClock = (provider: LedgerClockProvider | null, options: LedgerClockOptions = {}) => {
  const ttlMs = options.ttlMs ?? 5_000
  const localNow = options.localNow ?? (() => Date.now())
  const fallbackCloseTime = options.fallbackCloseTime ?? 0

  let cached: { closeTime: number; sequence: number | null; fetchedAt: number } | null = null
  let inflight: Promise<NetworkTime> | null = null

  const build = (closeTime: number, sequence: number | null, stale: boolean): NetworkTime => ({
    closeTime,
    sequence,
    skewSeconds: Math.round(localNow() / 1000 - closeTime),
    stale,
  })

  const fetchCloseTime = async (): Promise<NetworkTime> => {
    if (!provider) return build(cached?.closeTime ?? fallbackCloseTime, cached?.sequence ?? null, true)
    try {
      const latest = await provider.getLatestLedger()
      const closeTime = typeof latest.closeTime === 'number' ? latest.closeTime : null
      if (closeTime === null) throw new Error('ledger close time unavailable')
      cached = { closeTime, sequence: latest.sequence ?? null, fetchedAt: localNow() }
      return build(closeTime, cached.sequence, false)
    } catch {
      return build(cached?.closeTime ?? fallbackCloseTime, cached?.sequence ?? null, true)
    }
  }

  /** Network time from the latest ledger close time, cached for `ttlMs`. Never throws. */
  const networkNow = async (): Promise<NetworkTime> => {
    if (cached && localNow() - cached.fetchedAt < ttlMs) {
      return build(cached.closeTime, cached.sequence, false)
    }
    inflight ??= fetchCloseTime().finally(() => {
      inflight = null
    })
    return inflight
  }

  /** Drops the cached close time (used by tests and after a ledger-scoped invalidation). */
  const reset = () => {
    cached = null
    inflight = null
  }

  return { networkNow, reset }
}

const defaultClock = createLedgerClock(defaultProvider())

/** Cached network time derived from the latest ledger close time. */
export const networkNow = () => defaultClock.networkNow()

/** Test seam: swaps the ledger clock and returns a restore fn. */
export const setLedgerClock = (next: ReturnType<typeof createLedgerClock> | null) => {
  const previous = activeClock
  activeClock = next ?? defaultClock
  return () => {
    activeClock = previous
  }
}

let activeClock = defaultClock

/** The clock in use; `setLedgerClock` can replace it in tests. */
export const getLedgerClock = () => activeClock

/** Timebounds for a transaction built from the ledger close time, valid for `timeoutSeconds`. */
export const timeboundsFromLedger = (closeTime: number, timeoutSeconds = DEFAULT_TX_TIMEOUT_SECONDS) => ({
  minTime: Math.max(0, closeTime - LEDGER_CLOSE_MARGIN_SECONDS),
  maxTime: closeTime + timeoutSeconds,
})

/** Ledgerbounds for Soroban transactions: valid from the ledger the close time came from. */
export const ledgerboundsFromLedger = (sequence: number | null) =>
  sequence === null ? undefined : { minLedger: sequence, maxLedger: sequence + 60 }

/** True when the device clock is off by more than `thresholdSeconds` from the network. */
export const isClockSkewed = (time: NetworkTime, thresholdSeconds = DEFAULT_SKEW_WARNING_SECONDS) =>
  Math.abs(time.skewSeconds) > thresholdSeconds

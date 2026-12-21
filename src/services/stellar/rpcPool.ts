import { rpc } from '@stellar/stellar-sdk'

/** Minimal surface of `rpc.Server` the pool needs; keeps the pool unit-testable. */
export interface RpcProvider {
  getAccount: (address: string) => Promise<unknown>
  simulateTransaction: (tx: unknown) => Promise<unknown>
  sendTransaction: (tx: unknown) => Promise<unknown>
  getTransaction: (hash: string) => Promise<unknown>
  getLatestLedger: () => Promise<{ sequence: number }>
  getVersionInfo?: () => Promise<{ protocol?: number; version?: string }>
  getNetwork?: () => Promise<{ passphrase?: string; protocol?: number }>
}

/** Protocol range this SDK build is known to speak. */
export const SUPPORTED_PROTOCOL_MIN = 20
export const SUPPORTED_PROTOCOL_MAX = 23

export interface ProviderVersionInfo {
  url: string
  protocol: number | null
  rpcVersion: string | null
  networkPassphrase: string | null
  supported: boolean
}

export class ProtocolMismatchError extends Error {
  constructor(readonly info: ProviderVersionInfo) {
    super(
      `Soroban RPC protocol ${info.protocol ?? 'unknown'} is outside the supported range ` +
        `${SUPPORTED_PROTOCOL_MIN}-${SUPPORTED_PROTOCOL_MAX}. Writes are disabled; reads still work.`,
    )
    this.name = 'ProtocolMismatchError'
  }
}

export const isProtocolSupported = (protocol: number | null) =>
  protocol === null || (protocol >= SUPPORTED_PROTOCOL_MIN && protocol <= SUPPORTED_PROTOCOL_MAX)

export interface RpcPoolOptions {
  /** A provider is considered unhealthy for this long after a failed call. */
  cooldownMs?: number
  /** A provider whose ledger is more than this many ledgers behind the best one is skipped. */
  maxLedgerLag?: number
  /** How long a health/latency probe is trusted before it is refreshed. */
  probeTtlMs?: number
  now?: () => number
  createServer?: (url: string) => RpcProvider
}

interface ProviderState {
  url: string
  server: RpcProvider
  failures: number
  cooldownUntil: number
  /** Set when the provider answered 429/503 with Retry-After; not an outage. */
  retryAt: number
  latencyMs: number
  ledger: number
  probedAt: number
  version: ProviderVersionInfo | null
  versionAt: number
}

/** A throttled response (429/503 with Retry-After) is deferred, never marked unhealthy. */
export class ThrottledError extends Error {
  readonly retryAfterMs: number
  constructor(message: string, retryAfterMs: number) {
    super(message)
    this.name = 'ThrottledError'
    this.retryAfterMs = retryAfterMs
  }
}

const retryAfterMsOf = (error: unknown): number | null => {
  if (error instanceof ThrottledError) return error.retryAfterMs
  const e = error as { status?: number; statusCode?: number; response?: { status?: number; headers?: Record<string, string> } } | null
  const status = e?.status ?? e?.statusCode ?? e?.response?.status
  if (status !== 429 && status !== 503) return null
  const header = e?.response?.headers?.['retry-after'] ?? e?.response?.headers?.['Retry-After']
  if (!header) return null
  const seconds = Number(header)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(header)
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null
}

const defaultCreateServer = (url: string): RpcProvider =>
  new rpc.Server(url, { allowHttp: url.startsWith('http://') }) as unknown as RpcProvider

const isNotFound = (error: unknown) => error instanceof Error && /not found/i.test(error.message)

/**
 * Ordered pool of Soroban RPC providers.
 *
 * - `read` and `poll` fail over across providers (idempotent calls).
 * - `send` uses exactly one provider and never retries, so a transaction cannot be submitted twice.
 */
export const createRpcPool = (urls: string[], options: RpcPoolOptions = {}) => {
  const cooldownMs = options.cooldownMs ?? 30_000
  const maxLedgerLag = options.maxLedgerLag ?? 5
  const probeTtlMs = options.probeTtlMs ?? 15_000
  const now = options.now ?? (() => Date.now())
  const createServer = options.createServer ?? defaultCreateServer

  const unique = [...new Set(urls.map((url) => url.trim()).filter(Boolean))]
  if (unique.length === 0) throw new Error('At least one Soroban RPC URL is required.')
  const providers: ProviderState[] = unique.map((url) => ({
    url,
    server: createServer(url),
    failures: 0,
    cooldownUntil: 0,
    retryAt: 0,
    latencyMs: Number.POSITIVE_INFINITY,
    ledger: 0,
    probedAt: 0,
  }))

  const bestLedger = () => providers.reduce((best, provider) => Math.max(best, provider.ledger), 0)

  const isHealthy = (provider: ProviderState) => provider.cooldownUntil <= now()

  const isThrottled = (provider: ProviderState) => provider.retryAt > now()

  const markThrottled = (provider: ProviderState, retryAfterMs: number) => {
    provider.retryAt = now() + retryAfterMs
  }

  const isLagging = (provider: ProviderState) => {
    const best = bestLedger()
    return best > 0 && provider.ledger > 0 && best - provider.ledger > maxLedgerLag
  }

  /** Healthy, non-throttled providers first, then by latency, then by configured order. */
  const ordered = () => {
    const available = providers.filter((provider) => isHealthy(provider) && !isThrottled(provider))
    const healthy = available.filter((provider) => !isLagging(provider))
    const candidates = healthy.length > 0 ? healthy : available
    const pool = candidates.length > 0 ? candidates : providers.filter(isHealthy)
    const fallback = pool.length > 0 ? pool : providers
    return [...fallback].sort((a, b) => a.latencyMs - b.latencyMs)
  }

  const markSuccess = (provider: ProviderState, startedAt: number) => {
    provider.failures = 0
    provider.cooldownUntil = 0
    provider.retryAt = 0
    provider.latencyMs = now() - startedAt
  }

  const markFailure = (provider: ProviderState) => {
    provider.failures += 1
    provider.cooldownUntil = now() + cooldownMs * Math.min(provider.failures, 4)
  }

  /** Refreshes latency and ledger height for every provider; failures put a provider in cooldown. */
  const probe = async () => {
    await Promise.all(
      providers.map(async (provider) => {
        if (provider.probedAt > 0 && now() - provider.probedAt < probeTtlMs) return
        const startedAt = now()
        try {
          const { sequence } = await provider.server.getLatestLedger()
          provider.ledger = sequence
          provider.probedAt = now()
          markSuccess(provider, startedAt)
        } catch (error) {
          provider.probedAt = now()
          const retryAfterMs = retryAfterMsOf(error)
          if (retryAfterMs !== null) markThrottled(provider, retryAfterMs)
          else markFailure(provider)
        }
      }),
    )
  }

  const read = async <T>(call: (server: RpcProvider) => Promise<T>): Promise<T> => {
    await probe()
    let lastError: unknown
    for (const provider of ordered()) {
      const startedAt = now()
      try {
        const result = await call(provider.server)
        markSuccess(provider, startedAt)
        return result
      } catch (error) {
        // "Not found" is a real answer, not a provider outage: do not fail over.
        if (isNotFound(error)) {
          markSuccess(provider, startedAt)
          throw error
        }
        const retryAfterMs = retryAfterMsOf(error)
        if (retryAfterMs !== null) {
          markThrottled(provider, retryAfterMs)
        } else {
          markFailure(provider)
        }
        lastError = error
      }
    }
    throw lastError
  }

  /**
   * Submits to exactly one provider. Never retried on another provider: a retry could submit the
   * same transaction twice. The caller surfaces the error and decides whether to try again.
   */
  const send = async <T>(call: (server: RpcProvider) => Promise<T>): Promise<T> => {
    await probe()
    const [provider] = ordered()
    const startedAt = now()
    try {
      const result = await call(provider.server)
      markSuccess(provider, startedAt)
      return result
    } catch (error) {
      const retryAfterMs = retryAfterMsOf(error)
      if (retryAfterMs !== null) markThrottled(provider, retryAfterMs)
      else markFailure(provider)
      throw error
    }
  }

  /** Polls `getTransaction` by hash, failing over across providers between attempts. */
  const poll = async <T extends { status: string }>(
    hash: string,
    { attempts = 30, sleepStrategy }: { attempts?: number; sleepStrategy?: { sleep: (attempt: number) => Promise<void> } } = {},
  ): Promise<T> => {
    await probe()
    let lastError: unknown
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const result = await read((server) => server.getTransaction(hash) as Promise<T>)
        if (result.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return result
      } catch (error) {
        lastError = error
      }
      if (sleepStrategy) await sleepStrategy.sleep(attempt)
    }
    if (lastError) throw lastError
    return (await read((server) => server.getTransaction(hash))) as T
  }

  /**
   * Quorum read: queries every healthy provider in parallel and compares the decoded results.
   * Tolerates small ledger gaps (a provider lagging within `maxLedgerLag` is not a conflict).
   * Returns the agreed value plus every provider consulted, or a conflict when providers disagree.
   */
  const quorumRead = async <T>(
    call: (server: RpcProvider) => Promise<T>,
    equals: (a: T, b: T) => boolean = (a, b) => JSON.stringify(a) === JSON.stringify(b),
  ): Promise<QuorumResult<T>> => {
    await probe()
    const candidates = ordered()
    const settled = await Promise.all(
      candidates.map(async (provider) => {
        const startedAt = now()
        try {
          const value = await call(provider.server)
          markSuccess(provider, startedAt)
          return { url: provider.url, ok: true as const, value }
        } catch (error) {
          markFailure(provider)
          return { url: provider.url, ok: false as const, error }
        }
      }),
    )
    const consulted = settled.map((entry) => entry.url)
    const successes = settled.filter((entry): entry is { url: string; ok: true; value: T } => entry.ok)
    if (successes.length === 0) {
      const first = settled.find((entry) => !entry.ok)
      throw first && !first.ok ? first.error : new Error('No RPC provider answered the quorum read.')
    }
    const [first, ...rest] = successes
    const conflict = rest.some((entry) => !equals(first.value, entry.value))
    if (conflict) return { status: 'conflict', value: null, providers: consulted }
    return {
      status: successes.length > 1 ? 'verified' : 'verified-single-source',
      value: first.value,
      providers: consulted,
    }
  }

  return { read, send, poll, probe, providers, quorumRead }
}

export type QuorumStatus = 'verified' | 'verified-single-source' | 'conflict'

export interface QuorumResult<T> {
  status: QuorumStatus
  /** The agreed value, or null on conflict. */
  value: T | null
  /** Every provider URL consulted for this read. */
  providers: string[]
}

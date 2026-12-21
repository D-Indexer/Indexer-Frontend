/**
 * Minimal Soroban JSON-RPC client over `fetch`, for the read-only calls the public page and the
 * embed make (`getLatestLedger`, `simulateTransaction`, `getLedgerEntries`). It replaces the SDK's
 * `rpc.Server` on those paths so they do not pull in the full SDK. Writes keep using the SDK.
 */

export interface LatestLedger {
  id: string
  protocolVersion: number
  sequence: number
}

export interface SimulateResult {
  latestLedger: number
  /** Base64 `ScVal` return value; absent when the simulation failed or returned nothing. */
  resultXdr?: string
  /** Simulation failure message; set instead of `resultXdr` when the call cannot run. */
  error?: string
  /** Present when the simulated call touches expired state that must be restored first. */
  restorePreamble?: unknown
}

export interface LedgerEntry {
  key: string
  xdr: string
  lastModifiedLedgerSeq: number
  liveUntilLedgerSeq?: number
}

export interface RpcLite {
  getLatestLedger: () => Promise<LatestLedger>
  /** `transactionXdr` is a base64 `TransactionEnvelope`; the simulation never signs or submits it. */
  simulateTransaction: (transactionXdr: string) => Promise<SimulateResult>
  /** `keysXdr` are base64 `LedgerKey`s. */
  getLedgerEntries: (keysXdr: string[]) => Promise<{ entries: LedgerEntry[]; latestLedger: number }>
}

export interface RpcLiteOptions {
  /** Per-request timeout in milliseconds. */
  timeoutMs?: number
  fetch?: typeof fetch
}

interface JsonRpcResponse<T> {
  result?: T
  error?: { code: number; message: string }
}

export const createRpcLite = (url: string, options: RpcLiteOptions = {}): RpcLite => {
  const doFetch = options.fetch ?? fetch
  const timeoutMs = options.timeoutMs ?? 15_000
  let nextId = 1

  const call = async <T>(method: string, params: Record<string, unknown>): Promise<T> => {
    const response = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error(`Soroban RPC ${method} returned HTTP ${response.status}.`)
    const body = (await response.json()) as JsonRpcResponse<T>
    if (body.error) throw new Error(`${method}: ${body.error.message}`)
    if (body.result === undefined) throw new Error(`${method}: response has no result.`)
    return body.result
  }

  return {
    getLatestLedger: () => call<LatestLedger>('getLatestLedger', {}),

    simulateTransaction: async (transactionXdr) => {
      const result = await call<{
        latestLedger: number
        results?: Array<{ xdr: string }>
        error?: string
        restorePreamble?: unknown
      }>('simulateTransaction', { transaction: transactionXdr })
      return {
        latestLedger: result.latestLedger,
        resultXdr: result.results?.[0]?.xdr,
        error: result.error,
        restorePreamble: result.restorePreamble,
      }
    },

    getLedgerEntries: async (keysXdr) => {
      const result = await call<{ entries?: LedgerEntry[]; latestLedger: number }>('getLedgerEntries', { keys: keysXdr })
      return { entries: result.entries ?? [], latestLedger: result.latestLedger }
    },
  }
}

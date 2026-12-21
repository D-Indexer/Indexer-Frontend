/**
 * Hedged gateway reads: start the first gateway, start the next one whenever nothing has responded
 * after `hedgeDelayMs`, and keep the first response whose bytes verify against the CID. Losing legs
 * are aborted.
 *
 * Unverified bytes never win: a leg only counts once `verify` accepts its body. A leg that returns
 * wrong bytes is treated as a failure, and the race continues with the remaining gateways.
 */

export type HedgedFetchErrorCode = 'timeout' | 'unreachable' | 'bad_status' | 'too_large' | 'mismatch' | 'aborted'

export class HedgedFetchError extends Error {
  code: HedgedFetchErrorCode
  constructor(message: string, code: HedgedFetchErrorCode) {
    super(message)
    this.name = 'HedgedFetchError'
    this.code = code
  }
}

export interface HedgedFetchOptions {
  /** Delay before the next gateway starts while nothing has responded. Defaults to the observed P75. */
  hedgeDelayMs?: number
  /** Budget for each leg, from request start until its body is fully read. */
  timeoutMs: number
  /** Largest body accepted from any gateway. */
  maxBytes: number
  /** Resolves true only when `bytes` hash to `cid`. */
  verify: (cid: string, bytes: Uint8Array) => Promise<boolean>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

export interface HedgedFetchResult {
  bytes: Uint8Array
  gateway: string
}

const SAMPLE_WINDOW = 50
const MIN_SAMPLES_FOR_ADAPTIVE_DELAY = 5
const DEFAULT_HEDGE_DELAY_MS = 1_000
const MIN_HEDGE_DELAY_MS = 100
const EWMA_ALPHA = 0.3

/** Per-gateway EWMA of time-to-response in ms; lower is better. Kept in memory only. */
const latencyByGateway = new Map<string, number>()
/** Recent time-to-response samples across all gateways, used for the adaptive hedge delay. */
const recentLatencies: number[] = []

const recordLatency = (gateway: string, ms: number) => {
  const previous = latencyByGateway.get(gateway)
  latencyByGateway.set(gateway, previous === undefined ? ms : EWMA_ALPHA * ms + (1 - EWMA_ALPHA) * previous)
  recentLatencies.push(ms)
  if (recentLatencies.length > SAMPLE_WINDOW) recentLatencies.shift()
}

/** Failed legs push the gateway's EWMA toward the timeout without skewing the hedge-delay samples. */
const penalizeGateway = (gateway: string, ms: number) => {
  const previous = latencyByGateway.get(gateway)
  latencyByGateway.set(gateway, previous === undefined ? ms : EWMA_ALPHA * ms + (1 - EWMA_ALPHA) * previous)
}

/** Gateways sorted by observed latency; unmeasured gateways keep their configured order and go first. */
export const orderGateways = (gateways: string[]): string[] =>
  gateways
    .map((gateway, index) => ({ gateway, index, score: latencyByGateway.get(gateway) ?? 0 }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((entry) => entry.gateway)

/** P75 of recent time-to-response samples, clamped to `[MIN_HEDGE_DELAY_MS, cap]`. */
export const adaptiveHedgeDelayMs = (cap: number): number => {
  if (recentLatencies.length < MIN_SAMPLES_FOR_ADAPTIVE_DELAY) return Math.min(DEFAULT_HEDGE_DELAY_MS, cap)
  const sorted = [...recentLatencies].sort((a, b) => a - b)
  const p75 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.75) - 1)] ?? DEFAULT_HEDGE_DELAY_MS
  return Math.min(Math.max(p75, MIN_HEDGE_DELAY_MS), cap)
}

/** Clears the in-memory latency statistics. Intended for tests. */
export const resetHedgeStats = () => {
  latencyByGateway.clear()
  recentLatencies.length = 0
}

const tooLarge = (maxBytes: number) =>
  new HedgedFetchError(`The content is larger than the ${Math.round(maxBytes / 1024)} KiB limit.`, 'too_large')

/** Reads a response body, aborting as soon as `maxBytes` is exceeded. Mirrors `readLimited` in ipfsService. */
const readBounded = async (response: Response, maxBytes: number): Promise<Uint8Array> => {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    void response.body?.cancel().catch(() => undefined)
    throw tooLarge(maxBytes)
  }
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer())
    if (buffer.byteLength > maxBytes) throw tooLarge(maxBytes)
    return buffer
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      void reader.cancel().catch(() => undefined)
      throw tooLarge(maxBytes)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/**
 * Fetches `${gateway}/${cid}` from the gateways in a staggered race and resolves with the first body
 * that verifies. Rejects with the last leg's error when every gateway has failed, or with
 * `aborted` when `signal` fires.
 */
export const hedgedFetch = (
  cid: string,
  gateways: string[],
  options: HedgedFetchOptions,
): Promise<HedgedFetchResult> => {
  const { timeoutMs, maxBytes, verify, signal: parentSignal } = options
  const fetchImpl = options.fetchImpl ?? fetch
  const order = orderGateways(gateways)
  const hedgeDelayMs = options.hedgeDelayMs ?? adaptiveHedgeDelayMs(timeoutMs)

  if (order.length === 0) {
    return Promise.reject(new HedgedFetchError('No IPFS gateways are configured.', 'unreachable'))
  }
  if (parentSignal?.aborted) {
    return Promise.reject(new HedgedFetchError('The request was aborted.', 'aborted'))
  }

  return new Promise<HedgedFetchResult>((resolve, reject) => {
    const controllers = new Set<AbortController>()
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined
    let next = 0
    let pending = 0
    let responding = 0
    let settled = false
    let lastError = new HedgedFetchError('No IPFS gateway responded.', 'unreachable')

    const finish = () => {
      settled = true
      clearTimeout(hedgeTimer)
      parentSignal?.removeEventListener('abort', onAbort)
      for (const controller of controllers) controller.abort()
    }

    function onAbort() {
      if (settled) return
      finish()
      reject(new HedgedFetchError('The request was aborted.', 'aborted'))
    }

    const startNext = () => {
      if (settled || next >= order.length) return
      startLeg(order[next++] as string)
    }

    const armHedge = () => {
      clearTimeout(hedgeTimer)
      hedgeTimer = undefined
      if (settled || responding > 0 || next >= order.length) return
      hedgeTimer = setTimeout(() => {
        hedgeTimer = undefined
        if (responding === 0) startNext()
      }, hedgeDelayMs)
    }

    const startLeg = (gateway: string) => {
      const controller = new AbortController()
      controllers.add(controller)
      pending += 1
      const started = Date.now()
      let timedOut = false
      let hasResponded = false
      const timeout = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, timeoutMs)

      const leg = async (): Promise<HedgedFetchResult> => {
        const response = await fetchImpl(`${gateway}/${cid}`, { signal: controller.signal })
        if (!response.ok) {
          throw new HedgedFetchError(`The IPFS gateway returned ${response.status} for ${cid}.`, 'bad_status')
        }
        hasResponded = true
        responding += 1
        recordLatency(gateway, Date.now() - started)
        const bytes = await readBounded(response, maxBytes)
        if (!(await verify(cid, bytes))) {
          throw new HedgedFetchError(`${gateway} returned content that does not match CID ${cid}.`, 'mismatch')
        }
        return { bytes, gateway }
      }

      leg().then(
        (result) => {
          clearTimeout(timeout)
          pending -= 1
          if (settled) return
          finish()
          resolve(result)
        },
        (error: unknown) => {
          clearTimeout(timeout)
          controllers.delete(controller)
          pending -= 1
          if (hasResponded) responding -= 1
          if (settled) return
          if (error instanceof HedgedFetchError) {
            lastError = error
          } else if (timedOut) {
            lastError = new HedgedFetchError(`The IPFS gateway (${gateway}) took too long to respond.`, 'timeout')
          } else {
            lastError = new HedgedFetchError(`Could not reach the IPFS gateway (${gateway}).`, 'unreachable')
          }
          penalizeGateway(gateway, timeoutMs)
          if (pending === 0 && next >= order.length) {
            finish()
            reject(lastError)
            return
          }
          // Nothing else in flight: fail over now rather than waiting for the hedge delay.
          if (pending === 0) startNext()
          armHedge()
        },
      )

      armHedge()
    }

    parentSignal?.addEventListener('abort', onAbort, { once: true })
    startNext()
  })
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adaptiveHedgeDelayMs, hedgedFetch, HedgedFetchError, orderGateways, resetHedgeStats } from './hedgedFetch'

const CID = 'bafkreiexampleexampleexample'
const GOOD = 'hello portfolio'
const SLOW = 'https://slow.test/ipfs'
const FAST = 'https://fast.test/ipfs'
const THIRD = 'https://third.test/ipfs'
const verify = async (_cid: string, bytes: Uint8Array) => new TextDecoder().decode(bytes) === GOOD

interface Behaviour {
  latencyMs: number
  body?: string
  status?: number
}

/** Fake gateways that answer after their latency and reject with AbortError when the leg is aborted. */
const fakeGateways = (behaviours: Record<string, Behaviour>) =>
  vi.fn((url: RequestInfo | URL, init: RequestInit = {}) => {
    const href = String(url)
    const gateway = href.slice(0, href.lastIndexOf('/'))
    const behaviour = behaviours[gateway] as Behaviour
    const signal = init.signal as AbortSignal
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(
        () => resolve(new Response(behaviour.body ?? GOOD, { status: behaviour.status ?? 200 })),
        behaviour.latencyMs,
      )
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(new DOMException('aborted', 'AbortError'))
      })
    })
  })

/** Advances fake time in small steps until `promise` settles or `maxMs` elapses. */
const runUntilSettled = async (promise: Promise<unknown>, maxMs: number) => {
  let done = false
  promise.then(
    () => (done = true),
    () => (done = true),
  )
  for (let elapsed = 0; !done && elapsed < maxMs; elapsed += 10) {
    await vi.advanceTimersByTimeAsync(10)
  }
}

const p95 = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * 0.95) - 1] as number
}

describe('hedgedFetch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetHedgeStats()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('starts the next gateway after the hedge delay and resolves with the first verified body', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 10_000 }, [FAST]: { latencyMs: 100 } })
    const started = Date.now()
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 500, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })

    await runUntilSettled(result, 5_000)

    await expect(result).resolves.toMatchObject({ gateway: FAST })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  it('p95 is lower than sequential fallback when one gateway is slow', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 8_000 }, [FAST]: { latencyMs: 150 } })
    const measure = async (hedgeDelayMs: number) => {
      const durations: number[] = []
      for (let i = 0; i < 20; i++) {
        // No latency history, so the configured order (slow gateway first) is used every time.
        resetHedgeStats()
        const start = Date.now()
        const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })
        const elapsed = result.then(() => Date.now() - start)
        await runUntilSettled(elapsed, 20_000)
        durations.push(await elapsed)
      }
      return p95(durations)
    }

    // A hedge delay longer than the slow gateway's latency reproduces the old sequential fallback.
    const sequentialP95 = await measure(15_000)
    const hedgedP95 = await measure(500)

    expect(sequentialP95).toBeGreaterThanOrEqual(8_000)
    expect(hedgedP95).toBeLessThan(1_000)
  })

  it('aborts the losing requests once a winner is found', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 10_000 }, [FAST]: { latencyMs: 100 } })
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 500, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })

    await runUntilSettled(result, 5_000)
    await expect(result).resolves.toMatchObject({ gateway: FAST })

    const slowSignal = (fetchImpl.mock.calls[0] as [string, RequestInit])[1].signal as AbortSignal
    expect(slowSignal.aborted).toBe(true)
  })

  it('never lets a gateway returning wrong bytes win the race', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 50, body: 'tampered' }, [FAST]: { latencyMs: 300 } })
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 1_000, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })

    await runUntilSettled(result, 5_000)

    await expect(result).resolves.toEqual({ bytes: new TextEncoder().encode(GOOD), gateway: FAST })
  })

  it('rejects with a mismatch when every gateway returns wrong bytes', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 50, body: 'tampered' }, [FAST]: { latencyMs: 60, body: 'also wrong' } })
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 1_000, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })
    const outcome = result.catch((error: unknown) => error)

    await runUntilSettled(result, 5_000)

    await expect(outcome).resolves.toMatchObject({ code: 'mismatch' })
  })

  it('treats a body over the byte limit as a failed leg', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 50, body: 'x'.repeat(200) }, [FAST]: { latencyMs: 300 } })
    const alwaysValid = async () => true
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 1_000, timeoutMs: 15_000, maxBytes: 64, verify: alwaysValid, fetchImpl })

    await runUntilSettled(result, 5_000)

    await expect(result).resolves.toMatchObject({ gateway: FAST })
  })

  it('times out a slow leg and fails over to the next gateway', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 60_000 }, [FAST]: { latencyMs: 100 } })
    const result = hedgedFetch(CID, [SLOW], { hedgeDelayMs: 500, timeoutMs: 2_000, maxBytes: 1024, verify, fetchImpl })
    const outcome = result.catch((error: unknown) => error)

    await runUntilSettled(result, 5_000)

    await expect(outcome).resolves.toBeInstanceOf(HedgedFetchError)
    await expect(outcome).resolves.toMatchObject({ code: 'timeout' })
  })

  it('rejects with aborted when the caller aborts, and aborts every leg', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 10_000 }, [FAST]: { latencyMs: 10_000 } })
    const controller = new AbortController()
    const result = hedgedFetch(CID, [SLOW, FAST], { hedgeDelayMs: 100, timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl, signal: controller.signal })
    const outcome = result.catch((error: unknown) => error)

    await vi.advanceTimersByTimeAsync(200)
    controller.abort()
    await vi.advanceTimersByTimeAsync(0)

    await expect(outcome).resolves.toMatchObject({ code: 'aborted' })
    for (const [, init] of fetchImpl.mock.calls as unknown as [string, RequestInit][]) {
      expect((init.signal as AbortSignal).aborted).toBe(true)
    }
  })

  it('adapts the hedge delay to observed latencies', async () => {
    expect(adaptiveHedgeDelayMs(15_000)).toBe(1_000)

    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 2_000 } })
    for (let i = 0; i < 5; i++) {
      const result = hedgedFetch(CID, [SLOW], { timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })
      await runUntilSettled(result, 10_000)
      await expect(result).resolves.toMatchObject({ gateway: SLOW })
    }

    expect(adaptiveHedgeDelayMs(15_000)).toBe(2_000)
    expect(adaptiveHedgeDelayMs(500)).toBe(500)
  })

  it('reorders gateways by observed latency, putting unmeasured gateways first', async () => {
    const fetchImpl = fakeGateways({ [SLOW]: { latencyMs: 3_000 } })
    const result = hedgedFetch(CID, [SLOW], { timeoutMs: 15_000, maxBytes: 1024, verify, fetchImpl })
    await runUntilSettled(result, 5_000)
    await expect(result).resolves.toMatchObject({ gateway: SLOW })

    expect(orderGateways([SLOW, THIRD, FAST])).toEqual([THIRD, FAST, SLOW])
  })
})

import { describe, expect, it, vi } from 'vitest'
import { REPORT_LIMIT, REPORT_STORAGE_KEY, ReportError, remainingReports, submitReport } from './report'

const ENDPOINT = 'https://mock.example.org/moderation/reports'
const NOW = Date.parse('2026-12-21T12:00:00Z')

const memoryStorage = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

const input = { cid: 'bafkreigh2akiscaildcqabsyg3dfr6chu7y2gxh6ksaxrrm5x5ggzdtxy4', folder: 'jane', reason: 'spam' as const, details: '  looks like spam  ' }

describe('submitReport', () => {
  it('posts only the reason, details, CID and folder name as JSON', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }))
    const storage = memoryStorage()
    await submitReport(input, ENDPOINT, { fetchImpl, storage, now: NOW })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('omit')
    expect(JSON.parse(init.body as string)).toEqual({ cid: input.cid, folder: 'jane', reason: 'spam', details: 'looks like spam' })
    expect(remainingReports(storage, NOW)).toBe(REPORT_LIMIT.max - 1)
  })

  it('stops after the per-browser limit without calling the endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }))
    const storage = memoryStorage({ [REPORT_STORAGE_KEY]: JSON.stringify([NOW - 1000, NOW - 2000, NOW - 3000]) })
    await expect(submitReport(input, ENDPOINT, { fetchImpl, storage, now: NOW })).rejects.toThrow(/maximum number of reports/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('forgets reports older than the window', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }))
    const old = NOW - REPORT_LIMIT.windowMs - 1
    const storage = memoryStorage({ [REPORT_STORAGE_KEY]: JSON.stringify([old, old, old]) })
    await submitReport(input, ENDPOINT, { fetchImpl, storage, now: NOW })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid input before sending', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }))
    const options = { fetchImpl, storage: memoryStorage(), now: NOW }
    await expect(submitReport({ ...input, reason: 'vibes' as never }, ENDPOINT, options)).rejects.toBeInstanceOf(ReportError)
    await expect(submitReport({ ...input, details: 'x'.repeat(1001) }, ENDPOINT, options)).rejects.toThrow(/1000 characters/)
    await expect(submitReport(input, '', options)).rejects.toThrow(/not available/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('explains backend rate limiting and other rejections', async () => {
    const options = { storage: memoryStorage(), now: NOW }
    const limited = vi.fn(async () => new Response(null, { status: 429 }))
    await expect(submitReport(input, ENDPOINT, { ...options, fetchImpl: limited })).rejects.toThrow(/Too many reports/)
    const failed = vi.fn(async () => new Response(null, { status: 500 }))
    await expect(submitReport(input, ENDPOINT, { ...options, fetchImpl: failed })).rejects.toThrow('HTTP 500')
  })

  it('does not count a failed send against the limit', async () => {
    const storage = memoryStorage()
    const failed = vi.fn(async () => new Response(null, { status: 500 }))
    await expect(submitReport(input, ENDPOINT, { fetchImpl: failed, storage, now: NOW })).rejects.toBeInstanceOf(ReportError)
    expect(remainingReports(storage, NOW)).toBe(REPORT_LIMIT.max)
  })
})

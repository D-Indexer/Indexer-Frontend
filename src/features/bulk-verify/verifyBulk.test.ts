import { describe, expect, it, vi } from 'vitest'
import { buildFolder, CID_V1, OWNER } from '@/testing/fixtures'
import type { FolderDataSource } from '@/services/data/types'
import { parseNames } from './names'
import { BULK_VERIFY_CONCURRENCY, type BulkRow, verifyBulk } from './verifyBulk'

const onChain = { ipfsCid: CID_V1, templateId: 3, mintedAt: 1_700_000_000 }

/** A source where every `<name>.folder` exists and is minted, unless overridden. */
const fakeSource = (overrides: Partial<FolderDataSource> = {}) => {
  const source: FolderDataSource = {
    isDemo: false,
    listTemplates: vi.fn(),
    getFolderByOwner: vi.fn(),
    getFolderByName: vi.fn(async (name: string) => buildFolder({ name, owner: OWNER })),
    getPortfolio: vi.fn(),
    getPortfolioContent: vi.fn(async () => ({}) as never),
    verifyPortfolio: vi.fn(async () => [true, onChain] as [boolean, typeof onChain]),
    ...overrides,
  }
  return source
}

const runAll = async (text: string, source: FolderDataSource, options: { concurrency?: number; signal?: AbortSignal } = {}) => {
  const entries = parseNames(text)
  const rows: BulkRow[] = entries.map((entry) => ({ entry, state: 'queued', check: null }))
  await verifyBulk(entries, {
    source,
    ledger: 42,
    ...options,
    onRow: (index, row) => {
      rows[index] = row
    },
  })
  return rows
}

describe('verifyBulk', () => {
  it('reports verified only when the chain confirms and the content loads', async () => {
    const [row] = await runAll('jane', fakeSource())
    expect(row?.check).toMatchObject({
      status: 'verified',
      verified: true,
      owner: OWNER,
      cid: CID_V1,
      templateId: 3,
      mintedAt: 1_700_000_000,
      ledger: 42,
      contentError: null,
    })
  })

  it('does not verify when the on-chain CID content cannot be loaded', async () => {
    const source = fakeSource({ getPortfolioContent: vi.fn(async () => Promise.reject(new Error('gateway down'))) })
    const [row] = await runAll('jane', source)
    expect(row?.check).toMatchObject({ status: 'verified', verified: false, contentError: 'gateway down' })
  })

  it('reports not_verified when no portfolio NFT exists', async () => {
    const source = fakeSource({ verifyPortfolio: vi.fn(async () => [false, null]) })
    const [row] = await runAll('jane', source)
    expect(row?.check).toMatchObject({ status: 'not_minted', verified: false, cid: null })
  })

  it('reports unavailable when the chain read fails, without throwing', async () => {
    const source = fakeSource({ verifyPortfolio: vi.fn(async () => Promise.reject(new Error('rpc down'))) })
    const [row] = await runAll('jane', source)
    expect(row?.check).toMatchObject({ status: 'unavailable', verified: false, detail: expect.stringContaining('rpc down') })
  })

  it('reports not_found for unclaimed folders', async () => {
    const source = fakeSource({ getFolderByName: vi.fn(async () => null) })
    const [row] = await runAll('ghost', source)
    expect(row?.check).toMatchObject({ status: 'not_found', verified: false })
  })

  it('never sends invalid names to the data source', async () => {
    const source = fakeSource()
    const [row] = await runAll('-bad', source)
    expect(row?.check?.status).toBe('invalid')
    expect(source.getFolderByName).not.toHaveBeenCalled()
  })

  it('uses demo fixtures without querying the chain', async () => {
    const source = fakeSource({ isDemo: true, verifyPortfolio: vi.fn(async () => null) })
    const [row] = await runAll('jane', source)
    expect(row?.check).toMatchObject({ status: 'demo', verified: false, title: 'Demo data, not verified' })
    expect(source.verifyPortfolio).not.toHaveBeenCalled()
  })

  it('verifies 500 names with at most the configured concurrency in flight', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const source = fakeSource({
      getFolderByName: vi.fn(async (name: string) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 0))
        inFlight -= 1
        return buildFolder({ name, owner: OWNER })
      }),
    })
    const names = Array.from({ length: 500 }, (_, i) => `name${i}`).join('\n')
    const rows = await runAll(names, source)
    expect(rows.every((row) => row.state === 'done')).toBe(true)
    expect(maxInFlight).toBe(BULK_VERIFY_CONCURRENCY)
    expect(source.getFolderByName).toHaveBeenCalledTimes(500)
  })

  it('stops starting new checks on cancel and marks the rest cancelled', async () => {
    const controller = new AbortController()
    const entries = parseNames('a1\nb1\nc1\nd1')
    const rows: BulkRow[] = entries.map((entry) => ({ entry, state: 'queued', check: null }))
    await verifyBulk(entries, {
      source: fakeSource(),
      concurrency: 1,
      signal: controller.signal,
      onRow: (index, row) => {
        rows[index] = row
        if (row.state === 'done' && index === 0) controller.abort()
      },
    })
    expect(rows.map((row) => row.state)).toEqual(['done', 'cancelled', 'cancelled', 'cancelled'])
  })
})

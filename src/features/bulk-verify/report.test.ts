import { describe, expect, it } from 'vitest'
import { parseNames } from './names'
import { REPORT_COLUMNS, toReportCsv, toReportJson, toReportRecords } from './report'
import type { BulkRow } from './verifyBulk'

const checkedRow = (folder: string): BulkRow => ({
  entry: parseNames(folder)[0]!,
  state: 'done',
  check: {
    status: 'verified',
    verified: true,
    title: 'Verified on Stellar',
    detail: 'Contains, a "quote"',
    owner: 'GOWNER',
    cid: 'bafkreiabc',
    templateId: 3,
    mintedAt: 1_700_000_000,
    contentError: null,
    ledger: 42,
    checkedAt: '2026-12-21T00:00:00.000Z',
  },
})

describe('bulk verification report', () => {
  it('writes a header row and one row per name, with the verdict and evidence', () => {
    const csv = toReportCsv(toReportRecords([checkedRow('jane'), { entry: parseNames('ghost')[0]!, state: 'cancelled', check: null }]))
    const [header, first, second] = csv.trimEnd().split('\n')
    expect(header).toBe(REPORT_COLUMNS.join(','))
    expect(first).toContain('jane.folder,verified,true,Verified on Stellar')
    expect(first).toContain('bafkreiabc,3,1700000000,42')
    expect(second).toBe('ghost.folder,cancelled,,,,,,,,,,')
  })

  it('quotes cells containing commas and quotes', () => {
    const csv = toReportCsv(toReportRecords([checkedRow('jane')]))
    expect(csv).toContain('"Contains, a ""quote"""')
  })

  it('neutralises spreadsheet formulas in user-supplied text', () => {
    const invalid: BulkRow = { entry: parseNames('=cmd')[0]!, state: 'done', check: null }
    const csv = toReportCsv(toReportRecords([invalid]))
    expect(csv.split('\n')[1]?.startsWith("'=cmd.folder")).toBe(true)
  })

  it('writes JSON with a timestamp and a count', () => {
    const json = JSON.parse(toReportJson(toReportRecords([checkedRow('jane')]), new Date('2026-12-21T00:00:00Z')))
    expect(json).toMatchObject({ generatedAt: '2026-12-21T00:00:00.000Z', count: 1 })
    expect(json.results[0]).toMatchObject({ folder: 'jane.folder', status: 'verified', verified: true, cid: 'bafkreiabc' })
  })
})

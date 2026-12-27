import type { BulkRow } from './types'

export const REPORT_VERSION = 1

/** One exported row. Keys are stable so downstream spreadsheets and scripts can rely on them. */
export interface ReportRecord {
  name: string
  status: BulkRow['status']
  verdict: string | null
  verified: boolean | null
  title: string | null
  detail: string | null
  cid: string | null
  ledger: string | null
  contract_id: string | null
  owner: string | null
  on_chain_cid: string | null
  template_id: number | null
  minted_at: number | null
  content_loaded: boolean | null
  checked_at: string | null
  error: string | null
}

export const REPORT_COLUMNS: (keyof ReportRecord)[] = [
  'name',
  'status',
  'verdict',
  'verified',
  'title',
  'detail',
  'cid',
  'ledger',
  'contract_id',
  'owner',
  'on_chain_cid',
  'template_id',
  'minted_at',
  'content_loaded',
  'checked_at',
  'error',
]

export const toReportRecords = (rows: BulkRow[]): ReportRecord[] =>
  rows.map((row) => {
    const report = row.report
    return {
      name: row.name,
      status: row.status,
      verdict: report?.verdict ?? null,
      verified: report?.verified ?? null,
      title: report?.title ?? null,
      detail: report?.detail ?? null,
      cid: report?.cid ?? null,
      ledger: report?.ledger ?? null,
      contract_id: report?.contractId || null,
      owner: report?.owner ?? null,
      on_chain_cid: report?.onChainCid ?? null,
      template_id: report?.templateId ?? null,
      minted_at: report?.mintedAt ?? null,
      content_loaded: report?.contentLoaded ?? null,
      checked_at: report?.checkedAt ?? null,
      error: row.error ?? null,
    }
  })

/** Text cells starting with a spreadsheet formula trigger are prefixed so they stay plain text. */
const guardFormula = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value)

const csvCell = (value: string | number | boolean | null): string => {
  if (value === null) return ''
  const text = typeof value === 'string' ? guardFormula(value) : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const toCsv = (records: ReportRecord[]): string => {
  const lines = [REPORT_COLUMNS.join(',')]
  for (const record of records) {
    lines.push(REPORT_COLUMNS.map((column) => csvCell(record[column])).join(','))
  }
  return `${lines.join('\n')}\n`
}

export const toReportJson = (records: ReportRecord[], generatedAt: string): string =>
  `${JSON.stringify({ version: REPORT_VERSION, generatedAt, rows: records }, null, 2)}\n`

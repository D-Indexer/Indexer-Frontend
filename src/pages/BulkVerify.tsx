import { useMemo, useRef, useState } from 'react'
import { Button, Card, SectionHeader } from '@/components/ui'
import { FormField } from '@/components/forms/FormField'
import { parseNames, type NameEntry } from '@/features/bulk-verify/names'
import { downloadText, toReportCsv, toReportJson, toReportRecords } from '@/features/bulk-verify/report'
import { type BulkRow, verifyBulk } from '@/features/bulk-verify/verifyBulk'
import { PageContainer } from '@/layouts'
import { useDataSource } from '@/services/data/dataSourceFactory'
import { stellarService } from '@/services/stellar/stellarService'

const rowLabel = (row: BulkRow): string => {
  switch (row.state) {
    case 'queued':
      return 'Queued'
    case 'running':
      return 'Checking…'
    case 'cancelled':
      return 'Cancelled'
    case 'done':
      return row.check?.title ?? 'Done'
  }
}

/** `/verify` — checks many folder names at once. Names are parsed in the browser and never uploaded. */
export const BulkVerifyPage = () => {
  const source = useDataSource()
  const [text, setText] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  const [rows, setRows] = useState<BulkRow[]>([])
  const [running, setRunning] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const checkedCount = rows.filter((row) => row.state === 'done').length
  const hasResults = checkedCount > 0

  const records = useMemo(() => toReportRecords(rows), [rows])

  const loadFile = async (file: File | undefined) => {
    if (!file) return
    // Read locally; the file contents are only ever put into the textarea.
    setText(await file.text())
    setInputError(null)
  }

  const start = async () => {
    const entries: NameEntry[] = parseNames(text)
    if (entries.length === 0) {
      setInputError('Enter at least one folder name, one per line, or choose a CSV file.')
      return
    }
    setInputError(null)
    setRows(entries.map((entry) => ({ entry, state: 'queued', check: null })))
    setRunning(true)
    const controller = new AbortController()
    abortRef.current = controller

    const ledger = source.isDemo
      ? null
      : await stellarService
          .getLedgerSnapshot()
          .then((snapshot) => snapshot.latestLedger)
          .catch(() => null)

    await verifyBulk(entries, {
      source,
      ledger,
      signal: controller.signal,
      onRow: (index, row) => setRows((previous) => previous.map((item, i) => (i === index ? row : item))),
    })
    abortRef.current = null
    setRunning(false)
  }

  const exportReport = (format: 'csv' | 'json') => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    if (format === 'csv') downloadText(toReportCsv(records), `verification-${stamp}.csv`, 'text/csv')
    else downloadText(toReportJson(records), `verification-${stamp}.json`, 'application/json')
  }

  return (
    <PageContainer>
      <SectionHeader
        eyebrow="Recruiting"
        title="Bulk verification"
        description="Paste folder names (one per line) or choose a CSV file; the first column is read. Each name is checked against the Folder contract and the verdict matches the public page."
      />
      <Card>
        <FormField
          id="bulk-verify-names"
          label="Folder names"
          control="textarea"
          rows={8}
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={running}
          error={inputError ?? undefined}
          helpText="Names are read in your browser and are not uploaded. Duplicates are ignored."
        />
        <div className="cluster">
          <FormField
            id="bulk-verify-file"
            label="CSV file"
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            disabled={running}
            onChange={(event) => void loadFile(event.target.files?.[0])}
          />
        </div>
        <div className="cluster">
          <Button type="button" onClick={() => void start()} disabled={running || text.trim() === ''}>
            Verify names
          </Button>
          {running ? (
            <Button type="button" variant="secondary" onClick={() => abortRef.current?.abort()}>
              Cancel
            </Button>
          ) : null}
          <Button type="button" variant="secondary" onClick={() => exportReport('csv')} disabled={!hasResults}>
            Export CSV
          </Button>
          <Button type="button" variant="secondary" onClick={() => exportReport('json')} disabled={!hasResults}>
            Export JSON
          </Button>
        </div>
      </Card>

      {rows.length > 0 ? (
        <Card>
          <p role="status" aria-live="polite">
            {checkedCount} of {rows.length} checked{running ? '…' : ''}
          </p>
          <progress max={rows.length} value={checkedCount} aria-label="Verification progress" />
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Folder</th>
                  <th scope="col">Verdict</th>
                  <th scope="col">Owner</th>
                  <th scope="col">CID</th>
                  <th scope="col">Checked at</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.entry.folder}>
                    <td className="mono">{row.entry.folder}</td>
                    <td>{rowLabel(row)}</td>
                    <td className="mono">{row.check?.owner ?? '—'}</td>
                    <td className="mono">{row.check?.cid ?? '—'}</td>
                    <td>{row.check?.checkedAt ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </PageContainer>
  )
}

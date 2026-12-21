import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui'
import { env } from '@/config/env'
import {
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_REASONS,
  ReportError,
  submitReport,
  type ReportReason,
} from '@/services/moderation'

const REASON_LABELS: Record<ReportReason, string> = {
  illegal: 'Illegal content',
  copyright: 'Copyright infringement',
  harassment: 'Harassment or abuse',
  impersonation: 'Impersonation',
  spam: 'Spam',
  other: 'Other',
}

interface ReportDialogProps {
  folder: string
  cid: string | null
  onClose: () => void
}

/**
 * Lets a visitor report this page to the operator. Only the reason and optional details the visitor
 * types, plus the CID and folder name already on the page, are sent. Reuses the share dialog styles.
 */
export const ReportDialog = ({ folder, cid, onClose }: ReportDialogProps) => {
  const [reason, setReason] = useState<ReportReason | ''>('')
  const [details, setDetails] = useState('')
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [sending, setSending] = useState(false)

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
    }
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reason) {
      setStatus({ tone: 'error', text: 'Choose a reason.' })
      return
    }
    setSending(true)
    setStatus(null)
    try {
      await submitReport({ cid, folder, reason, details }, env.moderationReportUrl)
      setStatus({ tone: 'success', text: 'Thank you. The operator has received your report.' })
    } catch (error) {
      setStatus({
        tone: 'error',
        text: error instanceof ReportError ? error.message : 'The report could not be sent.',
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="share-dialog__backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title" onKeyDown={onKeyDown}>
        <h2 id="report-dialog-title">Report {folder}</h2>
        <form onSubmit={(event) => void onSubmit(event)} className="stack">
          <label>
            Reason
            <select value={reason} onChange={(event) => setReason(event.target.value as ReportReason | '')} required>
              <option value="">Choose a reason</option>
              {REPORT_REASONS.map((value) => (
                <option key={value} value={value}>
                  {REASON_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Details (optional)
            <textarea
              value={details}
              maxLength={REPORT_DETAILS_MAX_LENGTH}
              rows={4}
              onChange={(event) => setDetails(event.target.value)}
            />
          </label>
          <p className="muted">Only the reason, your details and this page&apos;s CID and folder name are sent.</p>
          <div className="cluster">
            <Button type="submit" disabled={sending}>
              {sending ? 'Sending…' : 'Send report'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
        <p className={status?.tone === 'error' ? 'notice notice--warning' : 'muted'} role="status">
          {status?.text ?? ''}
        </p>
      </div>
    </div>
  )
}

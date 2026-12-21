import { useState } from 'react'
import { Button } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { env } from '@/config/env'
import { createProofBundle, downloadJson } from '../downloadProof'
import type { Verification } from '../hooks/usePublicPortfolio'
import { ReportDialog } from './ReportDialog'
import { ShareDialog } from './ShareDialog'

interface PublicActionsProps {
  folderName: string
  /** CID shown on the page, included in a report. */
  cid?: string | null
  /** Needed for the proof download; the button only appears for on-chain verified portfolios. */
  proof?: { cid: string; owner: string; verification: Verification }
}

/** Visitor-facing actions on a public portfolio (share/QR, print / save as PDF, proof download, report). */
export const PublicActions = ({ folderName, cid = null, proof }: PublicActionsProps) => {
  const [shareOpen, setShareOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [proofError, setProofError] = useState<string | null>(null)
  const canonicalUrl = `${window.location.origin}${appRoutes.publicPortfolioFor(folderName)}`

  const downloadProof = async () => {
    if (!proof || proof.verification.status !== 'verified') return
    setProofError(null)
    try {
      const bundle = await createProofBundle({ cid: proof.cid, folder: folderName, onChain: proof.verification.onChain, owner: proof.owner })
      downloadJson(bundle, `${folderName}.proof.json`)
    } catch (error) {
      setProofError(error instanceof Error ? error.message : 'Could not create the proof bundle.')
    }
  }

  return (
    <div className="public-actions cluster">
      <Button type="button" variant="secondary" onClick={() => setShareOpen(true)}>
        Share / QR code
      </Button>
      <Button type="button" variant="secondary" onClick={() => window.print()}>
        Print / Save PDF
      </Button>
      {proof?.verification.status === 'verified' ? (
        <Button type="button" variant="secondary" onClick={() => void downloadProof()}>
          Download proof
        </Button>
      ) : null}
      {env.moderationReportUrl ? (
        <Button type="button" variant="ghost" onClick={() => setReportOpen(true)}>
          Report
        </Button>
      ) : null}
      {proofError ? (
        <span className="muted" role="alert">
          {proofError}
        </span>
      ) : null}
      {shareOpen ? <ShareDialog title={folderName} url={canonicalUrl} onClose={() => setShareOpen(false)} /> : null}
      {reportOpen ? <ReportDialog folder={folderName} cid={cid} onClose={() => setReportOpen(false)} /> : null}
    </div>
  )
}

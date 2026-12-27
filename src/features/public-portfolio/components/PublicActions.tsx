import { useState } from 'react'
import { Button } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { exportFilename, portfolioExportFormats, type ExportProvenance } from '@/features/portfolio/exporters'
import type { PortfolioContent } from '@/types'
import { createProofBundle, downloadJson, downloadText } from '../downloadProof'
import type { Verification } from '../hooks/usePublicPortfolio'
import { ShareDialog } from './ShareDialog'

interface PublicActionsProps {
  folderName: string
  /** Needed for the proof download; the button only appears for on-chain verified portfolios. */
  proof?: { cid: string; owner: string; verification: Verification }
  /** Needed for the Export menu; without it the menu is hidden. */
  content?: PortfolioContent
}

/** Visitor-facing actions on a public portfolio (share/QR, print / save as PDF, export, proof download). */
export const PublicActions = ({ folderName, proof, content }: PublicActionsProps) => {
  const [shareOpen, setShareOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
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

  const exportPortfolio = (formatId: string) => {
    const format = portfolioExportFormats.find((candidate) => candidate.id === formatId)
    if (!content || !format) return
    const provenance: ExportProvenance | undefined = proof ? { cid: proof.cid, verificationUrl: canonicalUrl } : undefined
    downloadText(format.serialize(content, provenance), exportFilename(folderName, format.extension), format.mimeType)
    setExportOpen(false)
  }

  return (
    <div className="public-actions cluster">
      <Button type="button" variant="secondary" onClick={() => setShareOpen(true)}>
        Share / QR code
      </Button>
      <Button type="button" variant="secondary" onClick={() => window.print()}>
        Print / Save PDF
      </Button>
      {content ? (
        <div className="export-menu">
          <Button
            type="button"
            variant="secondary"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((open) => !open)}
          >
            Export
          </Button>
          {exportOpen ? (
            <div
              className="export-menu__list cluster"
              role="menu"
              aria-label="Export formats"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setExportOpen(false)
              }}
            >
              {portfolioExportFormats.map((format) => (
                <Button key={format.id} type="button" variant="ghost" role="menuitem" onClick={() => exportPortfolio(format.id)}>
                  {format.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {proof?.verification.status === 'verified' ? (
        <Button type="button" variant="secondary" onClick={() => void downloadProof()}>
          Download proof
        </Button>
      ) : null}
      {proofError ? (
        <span className="muted" role="alert">
          {proofError}
        </span>
      ) : null}
      {shareOpen ? <ShareDialog title={folderName} url={canonicalUrl} onClose={() => setShareOpen(false)} /> : null}
    </div>
  )
}

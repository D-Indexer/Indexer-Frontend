import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui'
import { drawQrToCanvas, encodeQr, qrToSvg } from '@/utils/qr'
import { BADGE_ALT, badgeSnippets, badgeUrl, type BadgeTheme } from '../badge'

interface ShareDialogProps {
  /** Folder name; used in the badge URL. */
  folderName: string
  /** Indexer-Backend base URL that serves `/badge/:folderName.svg`. */
  badgeBaseUrl: string
  onClose: () => void
  title: string
  url: string
}

type ShareTab = 'qr' | 'badge'

const FOCUSABLE = 'button, [href], input, textarea, [tabindex]:not([tabindex="-1"])'

const download = (blob: Blob, filename: string) => {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.click()
  URL.revokeObjectURL(href)
}

/** Modal with a QR code and a README/website badge for the canonical public URL. Snippets are generated locally. */
export const ShareDialog = ({ badgeBaseUrl, folderName, onClose, title, url }: ShareDialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState('')
  const [tab, setTab] = useState<ShareTab>('qr')
  const [theme, setTheme] = useState<BadgeTheme>('light')
  const matrix = useMemo(() => encodeQr(url), [url])
  const svg = useMemo(() => qrToSvg(matrix, `QR code for ${url}`), [matrix, url])
  const badge = badgeUrl(badgeBaseUrl, folderName, theme)
  const snippets = badgeSnippets({ badge, page: url })
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => previous?.focus()
  }, [])

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const downloadSvg = () => download(new Blob([svg], { type: 'image/svg+xml' }), 'folder-qr.svg')

  const downloadPng = () => {
    const canvas = document.createElement('canvas')
    try {
      drawQrToCanvas(matrix, canvas, 10)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not create the PNG.')
      return
    }
    canvas.toBlob((blob) => (blob ? download(blob, 'folder-qr.png') : setStatus('Could not create the PNG.')), 'image/png')
  }

  const share = async () => {
    try {
      await navigator.share({ title, url })
    } catch {
      // The user dismissed the native sheet; nothing to report.
    }
  }

  const copyText = async (text: string, success: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setStatus(success)
    } catch {
      setStatus('Could not copy to the clipboard')
    }
  }

  return (
    <div className="share-dialog__backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="share-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        onKeyDown={onKeyDown}
      >
        <h2 id="share-dialog-title">Share {title}</h2>
        <div className="cluster" role="tablist" aria-label="Share options">
          <Button
            type="button"
            role="tab"
            id="share-tab-qr"
            aria-selected={tab === 'qr'}
            aria-controls="share-panel-qr"
            variant={tab === 'qr' ? 'primary' : 'secondary'}
            onClick={() => setTab('qr')}
          >
            QR code
          </Button>
          <Button
            type="button"
            role="tab"
            id="share-tab-badge"
            aria-selected={tab === 'badge'}
            aria-controls="share-panel-badge"
            variant={tab === 'badge' ? 'primary' : 'secondary'}
            onClick={() => setTab('badge')}
          >
            Badge
          </Button>
        </div>

        <div id="share-panel-qr" role="tabpanel" aria-labelledby="share-tab-qr" hidden={tab !== 'qr'} className="share-dialog__panel">
          <div className="share-dialog__qr" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="mono share-dialog__url">{url}</p>
          <div className="cluster">
            <Button type="button" variant="secondary" onClick={downloadSvg}>
              Download SVG
            </Button>
            <Button type="button" variant="secondary" onClick={downloadPng}>
              Download PNG
            </Button>
          </div>
        </div>

        <div id="share-panel-badge" role="tabpanel" aria-labelledby="share-tab-badge" hidden={tab !== 'badge'} className="share-dialog__panel">
          <p className="muted">The badge shows the server&apos;s verification result. The linked page is the source you can verify.</p>
          <div className="cluster" role="radiogroup" aria-label="Badge theme">
            <Button type="button" role="radio" aria-checked={theme === 'light'} variant={theme === 'light' ? 'primary' : 'secondary'} onClick={() => setTheme('light')}>
              Light
            </Button>
            <Button type="button" role="radio" aria-checked={theme === 'dark'} variant={theme === 'dark' ? 'primary' : 'secondary'} onClick={() => setTheme('dark')}>
              Dark
            </Button>
          </div>
          <div className="share-dialog__preview">
            <img src={badge} alt={`${BADGE_ALT} badge for ${folderName}`} />
          </div>
          <label className="share-dialog__snippet">
            <span>Markdown (GitHub README)</span>
            <textarea readOnly rows={2} value={snippets.markdown} className="mono" />
          </label>
          <Button type="button" variant="secondary" onClick={() => void copyText(snippets.markdown, 'Markdown copied')}>
            Copy Markdown
          </Button>
          <label className="share-dialog__snippet">
            <span>HTML (website)</span>
            <textarea readOnly rows={2} value={snippets.html} className="mono" />
          </label>
          <Button type="button" variant="secondary" onClick={() => void copyText(snippets.html, 'HTML copied')}>
            Copy HTML
          </Button>
        </div>

        <div className="cluster">
          <Button type="button" variant="secondary" onClick={() => void copyText(url, 'Link copied')}>
            Copy link
          </Button>
          {canShare ? (
            <Button type="button" variant="secondary" onClick={() => void share()}>
              Share via…
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        </div>
        <p className="muted" role="status">
          {status}
        </p>
      </div>
    </div>
  )
}

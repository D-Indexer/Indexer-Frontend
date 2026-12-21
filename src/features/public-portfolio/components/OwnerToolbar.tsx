import { useState } from 'react'
import { Button, ExternalLink, LinkButton } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { explorerLinks } from '@/services'
import { useWalletStore } from '@/store'
import type { TemplateRendering } from '../templates/registry'

interface OwnerToolbarProps {
  owner: string
  /** Renderer the portfolio is shown with; omitted when it falls back to the generic layout. */
  rendering?: TemplateRendering | null
}

/** Owner-only shortcuts. Renders nothing unless the connected wallet is exactly the folder owner. */
export const OwnerToolbar = ({ owner, rendering }: OwnerToolbarProps) => {
  const address = useWalletStore((state) => state.address)
  const [copied, setCopied] = useState(false)

  if (!address || address !== owner) return null

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <nav className="owner-toolbar" aria-label="Owner controls">
      <p className="owner-toolbar__title">This is your portfolio</p>
      {rendering ? (
        <p className="muted">
          Rendered with {rendering.name} v{rendering.version}
        </p>
      ) : null}
      {rendering?.upgradeTo ? (
        <p className="notice notice--warning" role="status">
          A newer {rendering.name} layout (v{rendering.upgradeTo}) is available. Publish your portfolio again to upgrade.
        </p>
      ) : null}
      <LinkButton to={appRoutes.dashboard} variant="secondary">
        Edit portfolio
      </LinkButton>
      <Button type="button" variant="secondary" onClick={() => void share()}>
        {copied ? 'Link copied' : 'Share'}
      </Button>
      <ExternalLink href={explorerLinks.account(owner)}>View on explorer</ExternalLink>
    </nav>
  )
}

import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { portfolioSharedElementName, runViewTransition } from '@/app/routing'
import { Badge, Card } from '@/components/ui'
import type { BadgeTone } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { env } from '@/config/env'
import { shortenKey } from '@/services'
import { stellarService } from '@/services/stellar/stellarService'
import type { ExplorePortfolio } from '@/types'
import { useInView } from '../hooks/useInView'

type Status = 'pending' | 'checking' | 'verified' | 'not_verified' | 'unavailable'

const badges: Record<Status | 'demo', { label: string; tone: BadgeTone }> = {
  pending: { label: 'Verification pending', tone: 'neutral' },
  checking: { label: 'Verifying…', tone: 'neutral' },
  verified: { label: 'Verified on Stellar', tone: 'success' },
  not_verified: { label: 'Not verified', tone: 'warning' },
  unavailable: { label: 'Verification unavailable', tone: 'warning' },
  demo: { label: 'Demo data, not verified', tone: 'warning' },
}

export interface ExploreCardProps extends Omit<ComponentPropsWithoutRef<'li'>, 'children'> {
  item: ExplorePortfolio
  /** Receives the row element so the virtualised list can measure its height. */
  rowRef?: (node: HTMLLIElement | null) => void
}

/** Calls `verify_portfolio` only once the card has scrolled into view, to limit RPC load. */
export const ExploreCard = ({ item, rowRef, ...liProps }: ExploreCardProps) => {
  const { ref, inView } = useInView<HTMLLIElement>()
  const [status, setStatus] = useState<Status>('pending')
  const navigate = useNavigate()
  const sharedName = portfolioSharedElementName(item.folderName)

  useEffect(() => {
    if (!inView || env.demoMode) return
    let cancelled = false
    setStatus('checking')
    stellarService
      .verifyPortfolio(item.owner)
      .then((ok) => !cancelled && setStatus(ok ? 'verified' : 'not_verified'))
      .catch(() => !cancelled && setStatus('unavailable'))
    return () => {
      cancelled = true
    }
  }, [inView, item.owner])

  const badge = badges[env.demoMode ? 'demo' : status]
  return (
    <li
      {...liProps}
      ref={(node) => {
        ref.current = node
        rowRef?.(node)
      }}
    >
      <Card className="explore-card">
        <div>
          <h2 className="explore-card__title" style={{ viewTransitionName: sharedName }}>
            <Link
              to={appRoutes.publicPortfolioFor(item.folderName)}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                if (event.button !== 0) return
                event.preventDefault()
                runViewTransition(() => navigate(appRoutes.publicPortfolioFor(item.folderName)))
              }}
            >
              {item.folderName}
            </Link>
          </h2>
          <p className="explore-card__meta">
            Template {item.templateId} · {shortenKey(item.owner)} · updated{' '}
            <time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleDateString()}</time>
          </p>
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </Card>
    </li>
  )
}

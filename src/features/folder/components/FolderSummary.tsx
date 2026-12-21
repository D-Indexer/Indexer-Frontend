import { Card, Identifier, LinkButton } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { explorerLinks, ipfsService } from '@/services'
import { isCid } from '@/types/brands'
import type { Folder, Portfolio } from '@/types'
import { formatDate, sanitizeDisplayText } from '@/utils/format'

interface FolderSummaryProps {
  folder: Folder
  portfolio: Portfolio | null
}

export const FolderSummary = ({ folder, portfolio }: FolderSummaryProps) => (
  <Card>
    <dl className="definition-list">
      <div>
        <dt>Folder</dt>
        <dd className="mono">
          <bdi>{sanitizeDisplayText(folder.name, 120)}</bdi>
        </dd>
      </div>
      <div>
        <dt>Owner</dt>
        <dd>
          <Identifier label="Owner address" value={folder.owner} href={explorerLinks.account(folder.owner)} />
        </dd>
      </div>
      <div>
        <dt>Claimed</dt>
        <dd>{formatDate(folder.claimedAt)}</dd>
      </div>
      {portfolio ? (
        <>
          <div>
            <dt>Template</dt>
            <dd>#{portfolio.templateId}</dd>
          </div>
          <div>
            <dt>Portfolio CID</dt>
            <dd>
              <Identifier label="Portfolio CID" value={portfolio.ipfsCid} href={isCid(portfolio.ipfsCid) ? ipfsService.gatewayUrl(portfolio.ipfsCid) : undefined} />
            </dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{formatDate(portfolio.updatedAt)}</dd>
          </div>
        </>
      ) : null}
    </dl>
    {portfolio ? (
      <div className="cluster card__actions">
        <LinkButton to={appRoutes.publicPortfolioFor(folder.name)} variant="secondary">
          View public page
        </LinkButton>
      </div>
    ) : null}
  </Card>
)

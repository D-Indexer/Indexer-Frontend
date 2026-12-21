import { useEffect, useState } from 'react'
import { useLoaderData, useParams } from 'react-router-dom'
import { AsyncContent, Card, ExternalLink } from '@/components/ui'
import {
  DivergenceNotice,
  ModerationInterstitial,
  OwnerToolbar,
  PortfolioView,
  PrintFooter,
  PublicActions,
  usePublicPortfolio,
  useDenylist,
  VerificationBadge,
  type PublicPortfolio,
} from '@/features/public-portfolio'
import { appRoutes } from '@/config/routes'
import { PageContainer } from '@/layouts'
import { ipfsService } from '@/services'
import { findDenylistMatch } from '@/services/moderation'
import { sanitizeDisplayText } from '@/utils/format'

export const PublicPortfolioPage = () => {
  const { folderName = '' } = useParams<{ folderName: string }>()
  const loaderData = useLoaderData() as PublicPortfolio | null | undefined
  const hookResult = usePublicPortfolio(folderName)
  const denylist = useDenylist()
  /** Folder whose hidden content the visitor chose to show anyway. */
  const [revealedFolder, setRevealedFolder] = useState('')

  // Use pre-fetched data from route loader if available, otherwise fallback to hook
  const data = loaderData !== undefined ? loaderData : hookResult.data
  const error = loaderData !== undefined ? null : hookResult.error
  const loading = loaderData !== undefined ? false : hookResult.loading
  const refetch = hookResult.refetch
  const hidden =
    data && denylist.status === 'ok' ? findDenylistMatch(denylist.entries, { cid: data.cid, folder: folderName }) : undefined

  useEffect(() => {
    const name = data?.content ? sanitizeDisplayText(data.content.name, 120) : sanitizeDisplayText(folderName, 120)
    document.title = data?.content ? `${name} · ${folderName}` : `${name} · Folder`
  }, [data, folderName])

  return (
    <PageContainer>
      <AsyncContent
        data={data}
        error={error}
        loading={loading}
        loadingLabel={`Loading ${folderName}…`}
        minHeight="24rem"
        onRetry={() => void refetch()}
        empty={{ title: 'Folder not found', description: `No one has claimed ${folderName}, or the indexer has not seen it yet.` }}
      >
        {(portfolio) => (
          <div className="public-portfolio">
            <OwnerToolbar owner={portfolio.folder.owner} />
            <PublicActions
              folderName={folderName}
              cid={portfolio.cid}
              proof={portfolio.cid ? { cid: portfolio.cid, owner: portfolio.folder.owner, verification: portfolio.verification } : undefined}
            />
            <VerificationBadge owner={portfolio.folder.owner} verification={portfolio.verification} />
            <DivergenceNotice divergence={portfolio.divergence} />
            {hidden && revealedFolder !== folderName ? (
              <ModerationInterstitial entry={hidden} cid={portfolio.cid} onReveal={() => setRevealedFolder(folderName)} />
            ) : portfolio.content ? (
              <>
                <Card>
                  <PortfolioView content={portfolio.content} templateId={portfolio.templateId} />
                </Card>
                {portfolio.cid ? (
                  <PrintFooter
                    checkedAt={new Date()}
                    cid={portfolio.cid}
                    url={`${window.location.origin}${appRoutes.publicPortfolioFor(folderName)}`}
                    verified={portfolio.verification.status === 'verified'}
                  />
                ) : null}
              </>
            ) : portfolio.cid ? (
              <div className="notice notice--warning notice--stack" aria-atomic="true">
                <p>The portfolio content could not be loaded from IPFS: {portfolio.contentError}</p>
                <p>
                  CID: <ExternalLink className="mono" href={ipfsService.gatewayBrowseUrl(portfolio.cid)}>{portfolio.cid}</ExternalLink>
                </p>
              </div>
            ) : (
              <div className="empty-state" role="status">
                <h1 className="page-title">
                  <bdi>{sanitizeDisplayText(portfolio.folder.name, 120)}</bdi>
                </h1>
                <p>This folder is claimed, but its owner has not minted a portfolio yet.</p>
              </div>
            )}
          </div>
        )}
      </AsyncContent>
    </PageContainer>
  )
}

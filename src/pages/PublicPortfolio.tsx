import { useEffect } from 'react'
import { useLoaderData, useParams } from 'react-router-dom'
import { AsyncContent, Card, ExternalLink } from '@/components/ui'
import {
  DivergenceNotice,
  mergePrivateSections,
  OwnerToolbar,
  PortfolioView,
  PrintFooter,
  PublicActions,
  SignatureNotice,
  usePrivateSections,
  usePublicPortfolio,
  VerificationBadge,
} from '@/features/public-portfolio'
import { appRoutes } from '@/config/routes'
import { PageContainer } from '@/layouts'
import { ipfsService } from '@/services'
import { sanitizeDisplayText } from '@/utils/format'

export const PublicPortfolioPage = () => {
  const { folderName = '' } = useParams<{ folderName: string }>()
  const loaderData = useLoaderData() as PublicPortfolio | null | undefined
  const hookResult = usePublicPortfolio(folderName)

  // Use pre-fetched data from route loader if available, otherwise fallback to hook
  const data = loaderData !== undefined ? loaderData : hookResult.data
  const error = loaderData !== undefined ? null : hookResult.error
  const loading = loaderData !== undefined ? false : hookResult.loading
  const refetch = hookResult.refetch
  const privateSections = usePrivateSections(data?.content)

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
              proof={portfolio.cid ? { cid: portfolio.cid, owner: portfolio.folder.owner, verification: portfolio.verification } : undefined}
            />
            <VerificationBadge owner={portfolio.folder.owner} verification={portfolio.verification} />
            <SignatureNotice status={portfolio.signature} />
            <DivergenceNotice divergence={portfolio.divergence} />
            {portfolio.content ? (
              <>
                {privateSections.status === 'locked' ? (
                  <div className="notice notice--stack" role="status">
                    <p>This portfolio has private sections. Open the link the owner shared with you to view them.</p>
                  </div>
                ) : null}
                {privateSections.status === 'failed' ? (
                  <div className="notice notice--warning notice--stack" role="alert">
                    <p>{privateSections.message} The owner may have rotated the key; ask them for a new link.</p>
                  </div>
                ) : null}
                <Card>
                  <PortfolioView
                    content={mergePrivateSections(portfolio.content, privateSections)}
                    templateId={portfolio.templateId}
                  />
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

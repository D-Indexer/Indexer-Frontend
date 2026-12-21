import { Link } from 'react-router-dom'
import { ExternalLink } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { buildCommit, env } from '@/config/env'
import { explorerLinks, shortenKey } from '@/services'

const REPO_URL = 'https://github.com/D-Indexer/Indexer-Frontend'

/** Short commit shown in the footer; `unknown` when built outside git. */
export const shortBuildCommit = (commit: string) => (commit === 'unknown' ? commit : commit.slice(0, 7))

export const Footer = () => {
  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <span>
          Folder · MIT licensed
          {' · build '}
          <ExternalLink className="mono" href={`${REPO_URL}/commit/${buildCommit}`} title={buildCommit}>
            {shortBuildCommit(buildCommit)}
          </ExternalLink>
          {' · '}
          <ExternalLink href={`${REPO_URL}/attestations`}>build provenance</ExternalLink>
          {' · '}
          <Link to={appRoutes.settings}>Privacy settings</Link>
        </span>
        <span>
          Stellar {env.stellarNetwork}
          {env.folderContractId ? (
            <>
              {' · contract '}
              <Identifier label="Folder contract" value={env.folderContractId} href={explorerLinks.contract(env.folderContractId)} visible={6} />
            </>
          ) : null}
        </span>
      </div>
    </footer>
  )
}

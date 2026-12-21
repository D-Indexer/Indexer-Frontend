import { Button, Card, ExternalLink } from '@/components/ui'
import { ipfsService } from '@/services'
import type { DenylistEntry, DenylistReason } from '@/services/moderation'

const REASON_LABELS: Record<DenylistReason, string> = {
  illegal: 'Illegal content',
  copyright: 'Copyright',
  harassment: 'Harassment',
  impersonation: 'Impersonation',
  spam: 'Spam',
  other: 'Other',
}

interface ModerationInterstitialProps {
  entry: DenylistEntry
  /** CID of the content being hidden. Always shown so visitors can verify or inspect it elsewhere. */
  cid: string | null
  onReveal: () => void
}

/**
 * Shown instead of a denylisted portfolio. It states the reason and reveals the CID and a gateway
 * link; nothing is silently removed. Visitors can still open the content with the button.
 */
export const ModerationInterstitial = ({ entry, cid, onReveal }: ModerationInterstitialProps) => (
  <Card>
    <section className="moderation-interstitial" aria-labelledby="moderation-interstitial-title">
      <h2 id="moderation-interstitial-title">This content is hidden on this site</h2>
      <p>
        The operator of this site has hidden {entry.kind === 'cid' ? 'this version of the portfolio' : 'this folder'} from
        public view. Reason: <strong>{REASON_LABELS[entry.reason]}</strong>.
      </p>
      {cid ? (
        <p>
          CID: <ExternalLink className="mono" href={ipfsService.gatewayBrowseUrl(cid)}>{cid}</ExternalLink>
        </p>
      ) : null}
      <p className="muted">
        Hiding applies only to this frontend. Other frontends and the blockchain may still show it. To appeal, contact the
        operator of this site.
      </p>
      <Button type="button" variant="secondary" onClick={onReveal}>
        Show content anyway
      </Button>
    </section>
  </Card>
)

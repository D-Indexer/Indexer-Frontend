import { Button, LinkButton } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import { useConsent } from '@/hooks/useConsent'
import { setConsentChoices } from '@/services/consent/consent'

/**
 * First-visit privacy notice. Non-blocking: it sits below the page content and never gates navigation.
 * It is hidden once the user has decided, or when the browser already sends an opt-out signal.
 */
export const ConsentNotice = () => {
  const { decided, optOutSignal } = useConsent()
  if (decided || optOutSignal) return null

  return (
    <section className="notice" aria-labelledby="consent-notice-title">
      <h2 id="consent-notice-title">Privacy choices</h2>
      <p className="muted">
        Folder can send anonymous performance measurements to help make it faster. Nothing is sent unless you accept.
        You can change this at any time in Settings.
      </p>
      <div className="cluster">
        <Button type="button" variant="secondary" onClick={() => setConsentChoices({ errors: false, performance: false })}>
          Reject
        </Button>
        <Button type="button" onClick={() => setConsentChoices({ errors: true, performance: true })}>
          Accept
        </Button>
        <LinkButton to={appRoutes.settings} variant="ghost">
          Manage in Settings
        </LinkButton>
      </div>
    </section>
  )
}

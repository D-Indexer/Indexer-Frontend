import type { ChangeEvent } from 'react'
import { Card } from '@/components/ui'
import { useConsent } from '@/hooks/useConsent'
import { OPTIONAL_CONSENT_CATEGORIES, setConsentChoices, type OptionalConsentCategory } from '@/services/consent/consent'

const CATEGORY_COPY: Record<OptionalConsentCategory, { description: string; label: string }> = {
  errors: {
    label: 'Error reports',
    description: 'Anonymous error details that help fix crashes. Only applies where error reporting is configured.',
  },
  performance: {
    label: 'Performance measurements',
    description:
      'Anonymous Core Web Vitals (loading, responsiveness and layout stability). No folder names, addresses or other identifiers.',
  },
}

/** Opt-in controls for optional telemetry. Changes apply immediately, without a reload. */
export const ConsentControls = () => {
  const { choices, optOutSignal } = useConsent()

  return (
    <Card className="stack">
      <div>
        <h2>Privacy and telemetry</h2>
        <p className="muted">
          Essential storage is always on. Optional measurements stay off until you turn them on, and turning one off
          stops it straight away.
        </p>
      </div>
      {optOutSignal ? (
        <div className="notice notice--warning" role="status">
          <p>
            Your browser sends a Do Not Track or Global Privacy Control signal, so optional measurements are off.
          </p>
        </div>
      ) : null}
      <fieldset className="stack" disabled={optOutSignal}>
        <legend>Optional measurements</legend>
        {OPTIONAL_CONSENT_CATEGORIES.map((category) => {
          const onChange = (event: ChangeEvent<HTMLInputElement>) => setConsentChoices({ [category]: event.target.checked })
          return (
            <label key={category} className="cluster">
              <input type="checkbox" checked={!optOutSignal && choices[category]} onChange={onChange} />
              <span>
                <strong>{CATEGORY_COPY[category].label}</strong>
                <span className="muted"> {CATEGORY_COPY[category].description}</span>
              </span>
            </label>
          )
        })}
      </fieldset>
    </Card>
  )
}

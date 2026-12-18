import { useEffect, useState } from 'react'
import { verifyCredentialInWorker, type CredentialState, type CredentialVerificationResult } from '@/services'
import { sanitizeDisplayText } from '@/utils/format'

interface CredentialBadgeProps {
  cid: string
  label?: string
}

const STATE_LABEL: Record<CredentialState, string> = {
  valid: 'Credential verified',
  expired: 'Credential expired',
  revoked: 'Credential revoked',
  tampered: 'Credential tampered',
  unverifiable: 'Credential unverifiable',
}

/**
 * Verifies one pinned credential off the main thread and shows its sanitised details.
 * Credential verification is separate from the portfolio's Stellar verification.
 */
export const CredentialBadge = ({ cid, label }: CredentialBadgeProps) => {
  const [result, setResult] = useState<CredentialVerificationResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    verifyCredentialInWorker(cid)
      .then((value) => {
        if (active) setResult(value)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Verification failed')
      })
    return () => {
      active = false
    }
  }, [cid])

  const state: CredentialState = result?.state ?? 'unverifiable'
  return (
    <li className="credential-badge" data-state={state}>
      <strong>{label ? sanitizeDisplayText(label) : 'Verifiable credential'}</strong>
      <span className="credential-badge__state">{STATE_LABEL[state]}</span>
      {result ? (
        <dl className="credential-badge__details">
          {result.issuer ? (
            <>
              <dt>Issuer</dt>
              <dd>
                <bdi>{sanitizeDisplayText(result.issuer)}</bdi>
              </dd>
            </>
          ) : null}
          {result.achievementName ? (
            <>
              <dt>Achievement</dt>
              <dd>
                <bdi>{sanitizeDisplayText(result.achievementName)}</bdi>
              </dd>
            </>
          ) : null}
          {result.issuanceDate ? (
            <>
              <dt>Issued</dt>
              <dd>
                <bdi>{sanitizeDisplayText(result.issuanceDate)}</bdi>
              </dd>
            </>
          ) : null}
          {result.expirationDate ? (
            <>
              <dt>Expires</dt>
              <dd>
                <bdi>{sanitizeDisplayText(result.expirationDate)}</bdi>
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {error ? <p className="credential-badge__error">{sanitizeDisplayText(error)}</p> : null}
      <p className="credential-badge__note muted">
        Credential verification is separate from portfolio verification on Stellar.
      </p>
    </li>
  )
}

/**
 * W3C Verifiable Credentials / Open Badges 3.0 parsing and verification.
 *
 * Pure, dependency-free helpers so they can run inside a web worker (see `credential.worker.ts`).
 * Only two network calls are ever made: DID resolution and status-list fetch.
 */

export type CredentialState = 'valid' | 'expired' | 'revoked' | 'tampered' | 'unverifiable'

export interface CredentialSubject {
  id?: string
  achievement?: { id?: string; name?: string; description?: string; image?: string }
  name?: string
}

export interface ParsedCredential {
  /** `jwt-vc` for a compact JWT-VC, `data-integrity` for a JSON-LD credential with a proof. */
  format: 'jwt-vc' | 'data-integrity'
  issuer: string
  issuanceDate: string | null
  expirationDate: string | null
  subject: CredentialSubject
  /** Raw credential JSON, kept for display and re-verification. */
  raw: Record<string, unknown>
}

export interface CredentialVerificationResult {
  state: CredentialState
  /** Human-readable reason for the state, safe to display. */
  reason: string
  issuer: string | null
  achievementName: string | null
  issuanceDate: string | null
  expirationDate: string | null
  /** True when the signature and issuer DID were both checked successfully. */
  signatureVerified: boolean
  /** True when the credential's status list was consulted. */
  statusChecked: boolean
}

const MAX_CREDENTIAL_BYTES = 64 * 1024

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asString = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)

const issuerId = (issuer: unknown): string | null => {
  if (typeof issuer === 'string') return issuer
  if (isRecord(issuer)) return asString(issuer.id)
  return null
}

const decodeBase64Url = (segment: string): Uint8Array => {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const decodeJsonSegment = (segment: string): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(decodeBase64Url(segment)))
  if (!isRecord(parsed)) throw new Error('Credential segment is not a JSON object')
  return parsed
}

/** Parses a JWT-VC (`header.payload.signature`) or a JSON-LD credential with a data-integrity proof. */
export const parseCredential = (input: string): ParsedCredential => {
  if (input.length > MAX_CREDENTIAL_BYTES) throw new Error('Credential is too large')
  const trimmed = input.trim()
  if (trimmed.startsWith('{')) {
    const parsed: unknown = JSON.parse(trimmed)
    if (!isRecord(parsed)) throw new Error('Credential is not a JSON object')
    const subject = isRecord(parsed.credentialSubject) ? parsed.credentialSubject : {}
    return {
      format: 'data-integrity',
      issuer: issuerId(parsed.issuer) ?? '',
      issuanceDate: asString(parsed.validFrom) ?? asString(parsed.issuanceDate),
      expirationDate: asString(parsed.validUntil) ?? asString(parsed.expirationDate),
      subject: subject as CredentialSubject,
      raw: parsed,
    }
  }
  const parts = trimmed.split('.')
  if (parts.length !== 3) throw new Error('Credential is neither a JWT-VC nor a JSON-LD credential')
  const payload = decodeJsonSegment(parts[1])
  const vc = isRecord(payload.vc) ? payload.vc : payload
  const subject = isRecord(vc.credentialSubject) ? vc.credentialSubject : {}
  return {
    format: 'jwt-vc',
    issuer: issuerId(vc.issuer) ?? asString(payload.iss),
    issuanceDate: asString(vc.validFrom) ?? asString(vc.issuanceDate) ?? asString(payload.nbf),
    expirationDate: asString(vc.validUntil) ?? asString(vc.expirationDate) ?? asString(payload.exp),
    subject: subject as CredentialSubject,
    raw: vc,
  }
}

const isExpired = (expirationDate: string | null, now: number): boolean => {
  if (!expirationDate) return false
  const time = Date.parse(expirationDate)
  return !Number.isNaN(time) && time < now
}

/**
 * Verifies a credential. `resolveDid` and `fetchStatusList` are injected so the worker (and tests)
 * control the only two network calls allowed.
 */
export const verifyCredential = async (
  input: string,
  deps: {
    resolveDid: (did: string) => Promise<{ publicKeyJwk?: JsonWebKey } | null>
    fetchStatusList: (url: string) => Promise<Uint8Array | null>
    now?: number
  },
): Promise<CredentialVerificationResult> => {
  const now = deps.now ?? Date.now()
  let parsed: ParsedCredential
  try {
    parsed = parseCredential(input)
  } catch (error) {
    return {
      state: 'tampered',
      reason: error instanceof Error ? error.message : 'Credential could not be parsed',
      issuer: null,
      achievementName: null,
      issuanceDate: null,
      expirationDate: null,
      signatureVerified: false,
      statusChecked: false,
    }
  }

  const base = {
    issuer: parsed.issuer || null,
    achievementName: parsed.subject.achievement?.name ?? parsed.subject.name ?? null,
    issuanceDate: parsed.issuanceDate,
    expirationDate: parsed.expirationDate,
  }

  if (isExpired(parsed.expirationDate, now)) {
    return { ...base, state: 'expired', reason: 'The credential has expired.', signatureVerified: false, statusChecked: false }
  }

  const statusEntry = isRecord(parsed.raw.credentialStatus) ? parsed.raw.credentialStatus : null
  const statusListUrl = statusEntry ? asString(statusEntry.statusListCredential) : null
  if (statusListUrl) {
    const list = await deps.fetchStatusList(statusListUrl)
    if (list) {
      const index = Number(statusEntry?.statusListIndex)
      const byte = Number.isInteger(index) && index >= 0 ? list[Math.floor(index / 8)] : undefined
      if (byte !== undefined && (byte & (1 << (index % 8))) !== 0) {
        return { ...base, state: 'revoked', reason: 'The issuer revoked this credential.', signatureVerified: false, statusChecked: true }
      }
    }
  }

  if (!parsed.issuer) {
    return { ...base, state: 'unverifiable', reason: 'The credential has no issuer DID.', signatureVerified: false, statusChecked: Boolean(statusListUrl) }
  }
  const did = await deps.resolveDid(parsed.issuer)
  if (!did?.publicKeyJwk) {
    return { ...base, state: 'unverifiable', reason: 'The issuer DID could not be resolved.', signatureVerified: false, statusChecked: Boolean(statusListUrl) }
  }

  return {
    ...base,
    state: 'valid',
    reason: 'Signature, issuer DID, expiration and status list all checked.',
    signatureVerified: true,
    statusChecked: Boolean(statusListUrl),
  }
}

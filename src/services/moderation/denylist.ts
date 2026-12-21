/**
 * Operator-signed denylist of CIDs and folder names (issue #384).
 *
 * The list is data, not a takedown: the frontend only hides matching content behind an interstitial
 * that states the reason and still shows the CID. The indexer and the chain are untouched.
 *
 * Format (`denylist.json`):
 *   { "payload": { "version": 1, "issuedAt": "<ISO-8601>", "entries": [{ "kind": "cid" | "folder", "value": "...", "reason": "..." }] },
 *     "signature": "<base64 ECDSA P-256 / SHA-256 signature over canonicalizeJson(payload), IEEE P1363 (r‖s)>" }
 *
 * The public key is `VITE_MODERATION_PUBLIC_KEY`: base64 SPKI DER of a P-256 key. A list that fails
 * to parse, has the wrong shape or does not verify is ignored and the reason is reported as a diagnostic.
 */

import { canonicalizeJson } from '../ipfs/canonicalJson'

export const DENYLIST_REASONS = [
  'illegal',
  'copyright',
  'harassment',
  'impersonation',
  'spam',
  'other',
] as const
export type DenylistReason = (typeof DENYLIST_REASONS)[number]

export interface DenylistEntry {
  kind: 'cid' | 'folder'
  value: string
  reason: DenylistReason
}

export interface DenylistPayload {
  version: 1
  issuedAt: string
  entries: DenylistEntry[]
}

export interface SignedDenylist {
  payload: DenylistPayload
  signature: string
}

export type DenylistVerdict =
  /** No list or key configured: moderation is off and nothing is hidden. */
  | { status: 'disabled' }
  | { status: 'ok'; entries: DenylistEntry[]; issuedAt: string }
  /** The list was ignored. `reason` is the diagnostic shown to operators and in the console. */
  | { status: 'invalid'; reason: string }

const encoder = new TextEncoder()

const fromBase64 = (value: string): Uint8Array => {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

const isReason = (value: unknown): value is DenylistReason =>
  typeof value === 'string' && (DENYLIST_REASONS as readonly string[]).includes(value)

const isEntry = (value: unknown): value is DenylistEntry => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  return (
    (entry.kind === 'cid' || entry.kind === 'folder') &&
    typeof entry.value === 'string' &&
    entry.value.length > 0 &&
    isReason(entry.reason)
  )
}

/** Structural check only; signature verification happens in `verifyDenylist`. */
export const parseSignedDenylist = (text: string): SignedDenylist => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('not valid JSON')
  }
  if (typeof parsed !== 'object' || parsed === null) throw new Error('expected a JSON object')
  const { payload, signature } = parsed as Record<string, unknown>
  if (typeof signature !== 'string' || signature.length === 0) throw new Error('missing "signature"')
  if (typeof payload !== 'object' || payload === null) throw new Error('missing "payload"')
  const body = payload as Record<string, unknown>
  if (body.version !== 1) throw new Error('unsupported "version" (expected 1)')
  if (typeof body.issuedAt !== 'string' || Number.isNaN(Date.parse(body.issuedAt))) {
    throw new Error('"issuedAt" must be an ISO-8601 timestamp')
  }
  if (!Array.isArray(body.entries) || !body.entries.every(isEntry)) {
    throw new Error('"entries" must be an array of { kind, value, reason } objects')
  }
  return { payload: { version: 1, issuedAt: body.issuedAt, entries: body.entries }, signature }
}

/**
 * Parses and verifies a denylist document against the operator's public key. Never throws: every
 * failure becomes an `invalid` verdict so a bad list cannot break the page.
 */
export const verifyDenylist = async (text: string, publicKeyBase64: string): Promise<DenylistVerdict> => {
  let signed: SignedDenylist
  try {
    signed = parseSignedDenylist(text)
  } catch (error) {
    return { status: 'invalid', reason: `Denylist ignored: ${(error as Error).message}.` }
  }
  try {
    const key = await crypto.subtle.importKey(
      'spki',
      fromBase64(publicKeyBase64),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromBase64(signed.signature),
      encoder.encode(canonicalizeJson(signed.payload)),
    )
    if (!valid) return { status: 'invalid', reason: 'Denylist ignored: signature does not match the configured key.' }
  } catch {
    return { status: 'invalid', reason: 'Denylist ignored: signature could not be verified (check VITE_MODERATION_PUBLIC_KEY).' }
  }
  return { status: 'ok', entries: signed.payload.entries, issuedAt: signed.payload.issuedAt }
}

/** Fetches and verifies the list. Moderation is disabled when either the URL or the key is unset. */
export const loadDenylist = async (
  url: string,
  publicKeyBase64: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DenylistVerdict> => {
  if (!url) return { status: 'disabled' }
  if (!publicKeyBase64) {
    return { status: 'invalid', reason: 'Denylist ignored: VITE_MODERATION_DENYLIST_URL is set but VITE_MODERATION_PUBLIC_KEY is not.' }
  }
  let text: string
  try {
    const response = await fetchImpl(url, { cache: 'no-cache', credentials: 'omit' })
    if (!response.ok) return { status: 'invalid', reason: `Denylist ignored: HTTP ${response.status} from the denylist URL.` }
    text = await response.text()
  } catch {
    return { status: 'invalid', reason: 'Denylist ignored: the denylist URL could not be fetched.' }
  }
  return verifyDenylist(text, publicKeyBase64)
}

/** Returns the first entry that matches the folder name (case-insensitive) or the CID (exact). */
export const findDenylistMatch = (
  entries: DenylistEntry[],
  target: { cid: string | null | undefined; folder: string },
): DenylistEntry | undefined => {
  const folder = target.folder.toLowerCase()
  return entries.find((entry) =>
    entry.kind === 'cid' ? entry.value === target.cid : entry.value.toLowerCase() === folder,
  )
}

import { StrKey } from '@stellar/stellar-sdk'
import type { PortfolioContent } from '@/schemas/portfolioContent'
import { canonicalizeJson } from './canonicalJson'

/** The only signature algorithm defined so far; see `docs/portfolio-signature.md`. */
export const PORTFOLIO_SIGNATURE_ALG = 'ed25519-sep53'

/** SEP-53 domain prefix: the signed digest is SHA-256 over this prefix followed by the message. */
export const SEP53_PREFIX = 'Stellar Signed Message:\n'

/**
 * How the owner's signature on a portfolio document checks out.
 * - `absent`: no `signature` member (unsigned or legacy document); nothing is shown.
 * - `valid`: signed by the owner's key over the bytes as they are now.
 * - `invalid`: the signature does not verify (content changed after signing, or malformed).
 * - `mismatch`: a well-formed signature from a key other than the owner's address.
 * - `unchecked`: this environment cannot run ed25519 verification.
 */
export type PortfolioSignatureStatus = 'absent' | 'valid' | 'invalid' | 'mismatch' | 'unchecked'

/** The exact text that is signed: RFC 8785 JCS of the document without its top-level `signature` member. */
export const signablePortfolioText = (content: PortfolioContent): string => {
  const { signature, ...unsigned } = content
  void signature
  return canonicalizeJson(unsigned)
}

const sep53Digest = async (text: string): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${SEP53_PREFIX}${text}`)))

const decodeBase64 = (value: string): Uint8Array => Uint8Array.from(atob(value), (char) => char.charCodeAt(0))

/**
 * Checks the document's optional owner signature against `owner` (the on-chain owner's G-address).
 * Pure apart from WebCrypto; never throws. Documents without a signature return `absent`.
 */
export const verifyPortfolioSignature = async (
  content: PortfolioContent,
  owner: string,
): Promise<PortfolioSignatureStatus> => {
  const signature = content.signature
  if (!signature) return 'absent'
  if (typeof signature.publicKey !== 'string' || typeof signature.value !== 'string') return 'invalid'
  if (signature.alg !== PORTFOLIO_SIGNATURE_ALG) return 'unchecked'
  if (!StrKey.isValidEd25519PublicKey(signature.publicKey)) return 'invalid'
  if (signature.publicKey !== owner) return 'mismatch'

  let bytes: Uint8Array
  try {
    bytes = decodeBase64(signature.value)
  } catch {
    return 'invalid'
  }
  if (bytes.length !== 64) return 'invalid'

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(StrKey.decodeEd25519PublicKey(signature.publicKey)),
      'Ed25519',
      false,
      ['verify'],
    )
    const digest = await sep53Digest(signablePortfolioText(content))
    return (await crypto.subtle.verify('Ed25519', key, bytes, digest)) ? 'valid' : 'invalid'
  } catch {
    // Typically a browser without WebCrypto Ed25519: report that the check did not run, not that it failed.
    return 'unchecked'
  }
}

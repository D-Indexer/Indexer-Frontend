import type { PortfolioSignatureStatus } from '@/services/ipfs/portfolioSignature'
import type { PublicPortfolio, Verification } from './hooks/usePublicPortfolio'

/** The owner-signature notice, shown separately from the on-chain verdict. Null when there is nothing to say. */
export interface SignatureVerdict {
  status: Exclude<PortfolioSignatureStatus, 'absent'>
  title: string
  detail: string
}

/** The verdict the public page shows, in a form both the UI and the CLI can consume. */
export interface PortfolioVerdict {
  /** `verified` only when the contract confirmed the portfolio and its content loaded. */
  verified: boolean
  status: Verification['status']
  /** One-line summary, identical to the badge title on the public page. */
  title: string
  /** Longer explanation, identical to the badge body on the public page. */
  detail: string
  /** Owner signature notice; null for unsigned documents, which carry no warning. Never affects `verified`. */
  signature: SignatureVerdict | null
}

export const describeSignature = (status: PortfolioSignatureStatus): SignatureVerdict | null => {
  switch (status) {
    case 'absent':
      return null
    case 'valid':
      return {
        status,
        title: 'Signed by owner',
        detail:
          "The document carries a signature from the owner's address over its canonical JSON, checked in this browser. It does not show that the content is current; the on-chain check above does that.",
      }
    case 'invalid':
      return {
        status,
        title: 'Signature does not match',
        detail: 'The owner signature does not verify against this content. It was changed after signing, or the signature is malformed.',
      }
    case 'mismatch':
      return {
        status,
        title: 'Signed by a different key',
        detail: "The signature comes from a key other than this folder's owner address. Do not treat the content as the owner's.",
      }
    case 'unchecked':
      return {
        status,
        title: 'Signature not checked',
        detail: 'This browser cannot verify ed25519 signatures, so the owner signature was not checked.',
      }
  }
}

export const describeVerification = (verification: Verification): { title: string; detail: string } => {
  switch (verification.status) {
    case 'verified':
      return {
        title: 'Verified on Stellar',
        detail:
          'verify_portfolio returned true for this owner on testnet, and the content below was loaded by the CID stored on-chain.',
      }
    case 'not_minted':
      return { title: 'Not verified', detail: 'The contract has no portfolio NFT for this owner yet.' }
    case 'unavailable':
      return {
        title: 'Verification unavailable',
        detail: `The contract could not be reached (${verification.reason}). The content below comes from the indexer and is unverified.`,
      }
    case 'demo':
      return { title: 'Demo data, not verified', detail: 'Demo mode does not query the contract.' }
  }
}

export const portfolioVerdict = (portfolio: PublicPortfolio): PortfolioVerdict => {
  const { title, detail } = describeVerification(portfolio.verification)
  return {
    verified: portfolio.verification.status === 'verified' && portfolio.content !== null,
    status: portfolio.verification.status,
    title,
    detail,
    signature: describeSignature(portfolio.signature),
  }
}
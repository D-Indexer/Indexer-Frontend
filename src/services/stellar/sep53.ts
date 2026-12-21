import { Keypair, StrKey } from '@stellar/stellar-base'

/**
 * SEP-53 signed-message proofs of address ownership.
 *
 * The signed payload is `"Stellar Signed Message:\n" + message`, hashed with SHA-256.
 * Binding the message to a domain and purpose prevents a signature collected for one
 * off-chain claim from being replayed against another.
 */

export const SEP53_PREFIX = 'Stellar Signed Message:\n'

export interface SignedMessageContext {
  /** Origin the claim is bound to, e.g. `indexer.example`. */
  domain: string
  /** What the signature authorises, e.g. `claim-folder`. */
  purpose: string
}

export interface SignedMessageProof {
  address: string
  message: string
  signature: string
  domain: string
  purpose: string
}

export class Sep53Error extends Error {
  constructor(
    message: string,
    readonly code: 'unsupported_wallet' | 'invalid_signature' | 'invalid_address' = 'invalid_signature',
  ) {
    super(message)
    this.name = 'Sep53Error'
  }
}

/** Builds the canonical, domain- and purpose-bound message that gets signed. */
export const buildMessage = (body: string, context: SignedMessageContext): string => {
  const domain = context.domain.trim().toLowerCase()
  const purpose = context.purpose.trim()
  if (!domain || !purpose) {
    throw new Sep53Error('A signed message must be bound to a domain and a purpose.')
  }
  return [
    `domain: ${domain}`,
    `purpose: ${purpose}`,
    '',
    body,
  ].join('\n')
}

/** The exact bytes SEP-53 signs: the prefixed message, SHA-256 hashed. */
export const sep53Payload = (message: string): Buffer =>
  Buffer.from(SEP53_PREFIX + message, 'utf8')

/** Verifies a base64 SEP-53 signature against an address and the exact message that was signed. */
export const verifyMessage = (
  message: string,
  signature: string,
  address: string,
): boolean => {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Sep53Error('The address is not a valid Stellar public key.', 'invalid_address')
  }
  try {
    const keypair = Keypair.fromPublicKey(address)
    return keypair.verify(sep53Payload(message), Buffer.from(signature, 'base64'))
  } catch {
    return false
  }
}

/** Verifies a proof, re-deriving the bound message so a different purpose/domain fails. */
export const verifyProof = (proof: SignedMessageProof, body: string): boolean => {
  const expected = buildMessage(body, { domain: proof.domain, purpose: proof.purpose })
  if (expected !== proof.message) {
    return false
  }
  return verifyMessage(proof.message, proof.signature, proof.address)
}

/** Wallet surface needed to sign a SEP-53 message. */
export interface MessageSigner {
  signMessage?: (message: string, address: string) => Promise<string>
}

/** True when the connected wallet exposes SEP-53 message signing. */
export const supportsMessageSigning = (wallet: MessageSigner): boolean =>
  typeof wallet.signMessage === 'function'

/**
 * Signs a domain- and purpose-bound message through the wallet adapter.
 * Throws `Sep53Error('unsupported_wallet')` when the wallet cannot sign messages.
 */
export const signMessage = async (
  wallet: MessageSigner,
  address: string,
  body: string,
  context: SignedMessageContext,
): Promise<SignedMessageProof> => {
  if (!supportsMessageSigning(wallet) || !wallet.signMessage) {
    throw new Sep53Error(
      'This wallet does not support SEP-53 message signing. Use a wallet that can sign messages.',
      'unsupported_wallet',
    )
  }
  const message = buildMessage(body, context)
  const signature = await wallet.signMessage(message, address)
  return {
    address,
    message,
    signature,
    domain: context.domain.trim().toLowerCase(),
    purpose: context.purpose.trim(),
  }
}

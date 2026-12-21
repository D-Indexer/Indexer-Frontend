import { Keypair, StrKey } from '@stellar/stellar-sdk'
import { describe, expect, it } from 'vitest'
import { demoPortfolioContent } from '@/data/fixtures'
import type { PortfolioContent } from '@/schemas/portfolioContent'
import { canonicalizeJson } from './canonicalJson'
import { signablePortfolioText, verifyPortfolioSignature } from './portfolioSignature'

/** RFC 8410 PKCS#8 prefix for an ed25519 private key; the 32-byte seed follows. */
const PKCS8_PREFIX = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]

const makeSigner = async () => {
  const keypair = Keypair.random()
  const seed = new Uint8Array(StrKey.decodeEd25519SecretSeed(keypair.secret()))
  const privateKey = await crypto.subtle.importKey('pkcs8', new Uint8Array([...PKCS8_PREFIX, ...seed]), 'Ed25519', false, ['sign'])
  return {
    publicKey: keypair.publicKey(),
    /** Signs the SEP-53 digest of the document's signable text, the same bytes a verifier reconstructs. */
    sign: async (content: PortfolioContent) => {
      const digest = new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`Stellar Signed Message:\n${signablePortfolioText(content)}`)),
      )
      const signature = new Uint8Array(await crypto.subtle.sign('Ed25519', privateKey, digest))
      return btoa(String.fromCharCode(...signature))
    },
  }
}

const withSignature = (content: PortfolioContent, publicKey: string, value: string): PortfolioContent => ({
  ...content,
  signature: { alg: 'ed25519-sep53', publicKey, value, signedAt: '2026-01-02T00:00:00.000Z' },
})

describe('portfolio signature', () => {
  it('signs the RFC 8785 text of the document without its signature member', () => {
    const text = signablePortfolioText(withSignature(demoPortfolioContent, 'GAAAA', 'x'))
    expect(text).toBe(canonicalizeJson(demoPortfolioContent))
    expect(text).not.toContain('"signature"')
  })

  it('reports absent for unsigned and legacy documents', async () => {
    const owner = Keypair.random().publicKey()
    expect(await verifyPortfolioSignature(demoPortfolioContent, owner)).toBe('absent')
  })

  it('verifies a document signed by the owner key', async () => {
    const signer = await makeSigner()
    const signed = withSignature(demoPortfolioContent, signer.publicKey, await signer.sign(demoPortfolioContent))
    expect(await verifyPortfolioSignature(signed, signer.publicKey)).toBe('valid')
  })

  it('flags tampered content', async () => {
    const signer = await makeSigner()
    const signed = withSignature(demoPortfolioContent, signer.publicKey, await signer.sign(demoPortfolioContent))
    expect(await verifyPortfolioSignature({ ...signed, headline: 'Changed after signing' }, signer.publicKey)).toBe('invalid')
  })

  it('flags a re-keyed document as a mismatch when the signer is not the owner', async () => {
    const owner = await makeSigner()
    const other = await makeSigner()
    const signed = withSignature(demoPortfolioContent, other.publicKey, await other.sign(demoPortfolioContent))
    expect(await verifyPortfolioSignature(signed, owner.publicKey)).toBe('mismatch')
  })

  it('flags a signature that does not come from the key it names', async () => {
    const owner = await makeSigner()
    const other = await makeSigner()
    const forged = withSignature(demoPortfolioContent, owner.publicKey, await other.sign(demoPortfolioContent))
    expect(await verifyPortfolioSignature(forged, owner.publicKey)).toBe('invalid')
  })

  it('flags malformed signature values', async () => {
    const owner = await makeSigner()
    expect(await verifyPortfolioSignature(withSignature(demoPortfolioContent, owner.publicKey, '!!!'), owner.publicKey)).toBe('invalid')
    expect(await verifyPortfolioSignature(withSignature(demoPortfolioContent, owner.publicKey, 'AAAA'), owner.publicKey)).toBe('invalid')
    expect(await verifyPortfolioSignature(withSignature(demoPortfolioContent, 'not-a-key', 'AAAA'), owner.publicKey)).toBe('invalid')
  })

  it('does not judge signatures under an algorithm it does not know', async () => {
    const owner = await makeSigner()
    const future = {
      ...demoPortfolioContent,
      signature: { alg: 'ed448-sep53', publicKey: owner.publicKey, value: 'AAAA', signedAt: '2026-01-02T00:00:00.000Z' },
    }
    expect(await verifyPortfolioSignature(future as unknown as PortfolioContent, owner.publicKey)).toBe('unchecked')
  })
})

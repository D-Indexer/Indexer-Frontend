import { describe, expect, it, vi } from 'vitest'
import { canonicalizeJson } from '../ipfs/canonicalJson'
import { findDenylistMatch, loadDenylist, verifyDenylist, type DenylistPayload } from './denylist'

const CID = 'bafkreigh2akiscaildcqabsyg3dfr6chu7y2gxh6ksaxrrm5x5ggzdtxy4'

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const generateOperatorKey = async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))
  return { privateKey: pair.privateKey, publicKey: toBase64(spki) }
}

const signPayload = async (payload: DenylistPayload, privateKey: CryptoKey) => {
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(canonicalizeJson(payload)),
  )
  return toBase64(new Uint8Array(signature))
}

const payload = (entries: DenylistPayload['entries']): DenylistPayload => ({
  version: 1,
  issuedAt: '2026-12-01T00:00:00Z',
  entries,
})

const signedDocument = async (privateKey: CryptoKey, entries: DenylistPayload['entries']) => {
  const body = payload(entries)
  return JSON.stringify({ payload: body, signature: await signPayload(body, privateKey) })
}

describe('verifyDenylist', () => {
  const entries = [
    { kind: 'cid' as const, value: CID, reason: 'copyright' as const },
    { kind: 'folder' as const, value: 'spam-folder', reason: 'spam' as const },
  ]

  it('accepts a list signed by the configured operator key', async () => {
    const operator = await generateOperatorKey()
    const verdict = await verifyDenylist(await signedDocument(operator.privateKey, entries), operator.publicKey)
    expect(verdict).toEqual({ status: 'ok', entries, issuedAt: '2026-12-01T00:00:00Z' })
  })

  it('ignores a list whose entries were changed after signing', async () => {
    const operator = await generateOperatorKey()
    const document = JSON.parse(await signedDocument(operator.privateKey, entries))
    document.payload.entries[0].reason = 'other'
    const verdict = await verifyDenylist(JSON.stringify(document), operator.publicKey)
    expect(verdict.status).toBe('invalid')
    expect(verdict).toMatchObject({ reason: expect.stringContaining('signature does not match') })
  })

  it('ignores a list signed by a different key', async () => {
    const operator = await generateOperatorKey()
    const attacker = await generateOperatorKey()
    const verdict = await verifyDenylist(await signedDocument(attacker.privateKey, entries), operator.publicKey)
    expect(verdict.status).toBe('invalid')
  })

  it('reports a diagnostic for malformed JSON and unknown reason codes', async () => {
    const operator = await generateOperatorKey()
    expect(await verifyDenylist('{not json', operator.publicKey)).toEqual({
      status: 'invalid',
      reason: 'Denylist ignored: not valid JSON.',
    })
    const unknownReason = JSON.parse(await signedDocument(operator.privateKey, entries))
    unknownReason.payload.entries[0].reason = 'vibes'
    const verdict = await verifyDenylist(JSON.stringify(unknownReason), operator.publicKey)
    expect(verdict).toMatchObject({ status: 'invalid', reason: expect.stringContaining('"entries"') })
  })

  it('reports a diagnostic when the configured key is not a valid SPKI key', async () => {
    const operator = await generateOperatorKey()
    const verdict = await verifyDenylist(await signedDocument(operator.privateKey, entries), 'bm90LWEta2V5')
    expect(verdict).toMatchObject({ status: 'invalid', reason: expect.stringContaining('VITE_MODERATION_PUBLIC_KEY') })
  })
})

describe('loadDenylist', () => {
  it('is disabled when no denylist URL is configured', async () => {
    expect(await loadDenylist('', '')).toEqual({ status: 'disabled' })
  })

  it('is invalid when a URL is set without a public key', async () => {
    const verdict = await loadDenylist('https://example.org/denylist.json', '')
    expect(verdict).toMatchObject({ status: 'invalid', reason: expect.stringContaining('VITE_MODERATION_PUBLIC_KEY') })
  })

  it('reports a diagnostic for HTTP errors and network failures', async () => {
    const operator = await generateOperatorKey()
    const notFound = vi.fn(async () => new Response('nope', { status: 404 }))
    expect(await loadDenylist('https://example.org/d.json', operator.publicKey, notFound)).toEqual({
      status: 'invalid',
      reason: 'Denylist ignored: HTTP 404 from the denylist URL.',
    })
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect((await loadDenylist('https://example.org/d.json', operator.publicKey, offline)).status).toBe('invalid')
  })

  it('fetches and verifies the signed document', async () => {
    const operator = await generateOperatorKey()
    const body = await signedDocument(operator.privateKey, [{ kind: 'cid', value: CID, reason: 'illegal' }])
    const fetchImpl = vi.fn(async () => new Response(body, { status: 200 }))
    const verdict = await loadDenylist('https://example.org/d.json', operator.publicKey, fetchImpl)
    expect(verdict.status).toBe('ok')
    expect(fetchImpl).toHaveBeenCalledWith('https://example.org/d.json', { cache: 'no-cache', credentials: 'omit' })
  })
})

describe('findDenylistMatch', () => {
  const entries = [
    { kind: 'cid' as const, value: CID, reason: 'copyright' as const },
    { kind: 'folder' as const, value: 'Spam-Folder', reason: 'spam' as const },
  ]

  it('matches a CID exactly', () => {
    expect(findDenylistMatch(entries, { cid: CID, folder: 'jane' })?.reason).toBe('copyright')
    expect(findDenylistMatch(entries, { cid: CID.toUpperCase(), folder: 'jane' })).toBeUndefined()
  })

  it('matches a folder name case-insensitively', () => {
    expect(findDenylistMatch(entries, { cid: null, folder: 'spam-folder' })?.reason).toBe('spam')
  })

  it('returns undefined when nothing matches', () => {
    expect(findDenylistMatch(entries, { cid: null, folder: 'jane' })).toBeUndefined()
  })
})

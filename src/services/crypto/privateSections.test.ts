import { afterEach, describe, expect, it } from 'vitest'
import {
  buildPrivateSectionsShareUrl,
  decryptPrivateSections,
  encryptPrivateSections,
  generatePrivateSectionsKey,
  PrivateSectionsError,
  readPrivateSectionsKey,
  stripPrivateSectionsFragment,
} from './privateSections'

const SECTIONS = { phone: '+1 555 0100', salary: '150k' }

describe('private sections encryption', () => {
  it('round-trips sections with the key that encrypted them', async () => {
    const { envelope, key } = await encryptPrivateSections(SECTIONS)
    expect(envelope.alg).toBe('AES-GCM-256')
    expect(await decryptPrivateSections(envelope, key)).toEqual(SECTIONS)
  })

  it('never puts plaintext or the key into the envelope', async () => {
    const { envelope, key } = await encryptPrivateSections(SECTIONS)
    const serialized = JSON.stringify(envelope)
    expect(serialized).not.toContain('555')
    expect(serialized).not.toContain(key)
  })

  it('rejects a wrong key', async () => {
    const { envelope } = await encryptPrivateSections(SECTIONS)
    await expect(decryptPrivateSections(envelope, generatePrivateSectionsKey())).rejects.toBeInstanceOf(PrivateSectionsError)
  })

  it('rejects tampered ciphertext', async () => {
    const { envelope, key } = await encryptPrivateSections(SECTIONS)
    const tampered = { ...envelope, ciphertext: envelope.ciphertext.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')) }
    await expect(decryptPrivateSections(tampered, key)).rejects.toBeInstanceOf(PrivateSectionsError)
  })

  it('rejects malformed keys and IVs', async () => {
    const { envelope } = await encryptPrivateSections(SECTIONS)
    await expect(decryptPrivateSections(envelope, 'short')).rejects.toBeInstanceOf(PrivateSectionsError)
    await expect(decryptPrivateSections({ ...envelope, iv: 'AAAA' }, generatePrivateSectionsKey())).rejects.toBeInstanceOf(PrivateSectionsError)
  })

  it('rotation with a fresh key invalidates the previous key for the new envelope', async () => {
    const first = await encryptPrivateSections(SECTIONS)
    const rotated = await encryptPrivateSections({ ...SECTIONS, phone: '+1 555 0199' })
    expect(rotated.key).not.toBe(first.key)
    await expect(decryptPrivateSections(rotated.envelope, first.key)).rejects.toBeInstanceOf(PrivateSectionsError)
    // Old CIDs keep their envelope and remain decryptable with their own key.
    expect(await decryptPrivateSections(first.envelope, first.key)).toEqual(SECTIONS)
  })

  it('uses a fresh IV for every encryption', async () => {
    const key = generatePrivateSectionsKey()
    const a = await encryptPrivateSections(SECTIONS, key)
    const b = await encryptPrivateSections(SECTIONS, key)
    expect(a.envelope.iv).not.toBe(b.envelope.iv)
    expect(a.envelope.ciphertext).not.toBe(b.envelope.ciphertext)
  })
})

describe('fragment key handling', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('reads the key from the fragment only', () => {
    expect(readPrivateSectionsKey('#k=abc_-123')).toBe('abc_-123')
    expect(readPrivateSectionsKey('')).toBeNull()
    expect(readPrivateSectionsKey('#k=')).toBeNull()
    expect(readPrivateSectionsKey('#other=1')).toBeNull()
  })

  it('builds a share URL that carries the key after the hash', () => {
    const url = buildPrivateSectionsShareUrl('https://example.test/p/jane.folder?x=1', 'KEY')
    expect(url).toBe('https://example.test/p/jane.folder?x=1#k=KEY')
    expect(new URL(url).search).toBe('?x=1')
  })

  it('strips the fragment from the address bar and keeps path and query', () => {
    window.history.replaceState(null, '', '/p/jane.folder?x=1#k=SECRET')
    stripPrivateSectionsFragment()
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/p/jane.folder')
    expect(window.location.search).toBe('?x=1')
    expect(window.location.href).not.toContain('SECRET')
  })
})

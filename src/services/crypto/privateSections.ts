/**
 * Encryption for portfolio "private sections" (e.g. phone number, salary expectations).
 *
 * IPFS content is public, so private sections are encrypted client-side with AES-GCM-256 before
 * they are pinned. The key never leaves the owner's share link: it is carried in the URL fragment
 * (`#k=<base64url>`), which browsers do not send to servers or in the Referer header.
 *
 * Rotation: encrypting again with a fresh key (`encryptPrivateSections` without a key) produces a
 * new envelope. Documents pinned earlier keep their old envelope, so old keys still decrypt old
 * CIDs but not the current version.
 */

import type { PrivateSectionsEnvelope } from '@/schemas/portfolioContent'

export const PRIVATE_SECTIONS_ALG = 'AES-GCM-256' as const
export const PRIVATE_SECTIONS_FRAGMENT_PARAM = 'k'

const KEY_BYTES = 32
const IV_BYTES = 12

/** Stored in the portfolio document in place of plaintext private sections (shape defined in `@/schemas/portfolioContent`). */
export type { PrivateSectionsEnvelope }

export interface EncryptedPrivateSections {
  envelope: PrivateSectionsEnvelope
  /** base64url key for the share link fragment. Never store it in the document. */
  key: string
}

/** Thrown when a key is malformed, the wrong key is used, or the envelope was tampered with. */
export class PrivateSectionsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PrivateSectionsError'
  }
}

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (value: string): Uint8Array => {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) throw new PrivateSectionsError('Value is not base64url.')
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  try {
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
  } catch {
    throw new PrivateSectionsError('Value is not base64url.')
  }
}

const importKey = (raw: Uint8Array, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM' }, false, [usage])

/** Generates a fresh random 256-bit key, base64url-encoded. */
export const generatePrivateSectionsKey = (): string =>
  toBase64Url(crypto.getRandomValues(new Uint8Array(KEY_BYTES)))

/**
 * Encrypts a map of private sections. Pass `key` to reuse one; omit it to rotate to a new key.
 */
export const encryptPrivateSections = async (
  sections: Record<string, string>,
  key: string = generatePrivateSectionsKey(),
): Promise<EncryptedPrivateSections> => {
  const raw = fromBase64Url(key)
  if (raw.length !== KEY_BYTES) throw new PrivateSectionsError('Key must be 256 bits.')
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const plaintext = new TextEncoder().encode(JSON.stringify(sections))
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await importKey(raw, 'encrypt'),
    plaintext,
  )
  return {
    envelope: {
      alg: PRIVATE_SECTIONS_ALG,
      iv: toBase64Url(iv),
      ciphertext: toBase64Url(new Uint8Array(cipher)),
    },
    key,
  }
}

const isStringRecord = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((item) => typeof item === 'string')

/** Decrypts an envelope with the key from a share link. Rejects on any mismatch. */
export const decryptPrivateSections = async (
  envelope: PrivateSectionsEnvelope,
  key: string,
): Promise<Record<string, string>> => {
  const raw = fromBase64Url(key)
  if (raw.length !== KEY_BYTES) throw new PrivateSectionsError('Key must be 256 bits.')
  const iv = fromBase64Url(envelope.iv)
  if (iv.length !== IV_BYTES) throw new PrivateSectionsError('Invalid IV.')
  let plaintext: ArrayBuffer
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      await importKey(raw, 'decrypt'),
      fromBase64Url(envelope.ciphertext) as BufferSource,
    )
  } catch {
    throw new PrivateSectionsError('Private sections could not be decrypted with this link.')
  }
  const sections: unknown = JSON.parse(new TextDecoder().decode(plaintext))
  if (!isStringRecord(sections)) throw new PrivateSectionsError('Decrypted private sections are malformed.')
  return sections
}

/** Reads the key from a URL fragment such as `#k=abc`. Returns null when absent or empty. */
export const readPrivateSectionsKey = (hash: string): string | null => {
  const key = new URLSearchParams(hash.replace(/^#/, '')).get(PRIVATE_SECTIONS_FRAGMENT_PARAM)
  return key ? key : null
}

/** Builds a share link that carries the key in the fragment only. */
export const buildPrivateSectionsShareUrl = (url: string, key: string): string => {
  const base = new URL(url)
  base.hash = `${PRIVATE_SECTIONS_FRAGMENT_PARAM}=${key}`
  return base.toString()
}

/**
 * Removes the fragment from the address bar without a new history entry, keeping the router state.
 * Call after the key has been read so it does not linger in screenshots, bookmarks or back history.
 */
export const stripPrivateSectionsFragment = (): void => {
  if (typeof window === 'undefined' || readPrivateSectionsKey(window.location.hash) === null) return
  const { pathname, search } = window.location
  window.history.replaceState(window.history.state, '', `${pathname}${search}`)
}

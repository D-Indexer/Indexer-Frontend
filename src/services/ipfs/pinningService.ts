/**
 * Browser-side client for the IPFS Pinning Service API (PSA) spec:
 * `POST /pins` and `GET /pins?cid=`.
 *
 * The provider token is user-supplied and only ever sent to the endpoint the user chose.
 * By default it lives in memory for the tab's lifetime; optional persistence is encrypted
 * with a key derived from a user passphrase (PBKDF2 + AES-GCM) and requires explicit consent.
 * `forget()` clears every trace: memory, storage and any cached status.
 */

const STORAGE_KEY = 'folder.ipfs.pinningProvider'
const PBKDF2_ITERATIONS = 210_000

export interface PinningProviderConfig {
  endpoint: string
  token: string
}

export type PinStatus = 'queued' | 'pinning' | 'pinned' | 'failed'

export interface PinRequestResult {
  requestId: string
  status: PinStatus
}

export class PinningServiceError extends Error {
  code: 'invalid_endpoint' | 'unauthorized' | 'http' | 'network' | 'invalid_response' | 'decrypt'
  constructor(message: string, code: PinningServiceError['code'] = 'http') {
    super(message)
    this.name = 'PinningServiceError'
    this.code = code
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Only https endpoints are accepted (http is allowed for localhost mock servers). */
export const normalizeEndpoint = (endpoint: string): string => {
  const trimmed = endpoint.trim().replace(/\/+$/, '')
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new PinningServiceError('Enter a valid pinning service endpoint URL.', 'invalid_endpoint')
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new PinningServiceError('The pinning service endpoint must use https.', 'invalid_endpoint')
  }
  return trimmed
}

const toPinStatus = (value: unknown): PinStatus => {
  if (value === 'queued' || value === 'pinning' || value === 'pinned' || value === 'failed') return value
  return 'queued'
}

const parsePin = (payload: unknown): PinRequestResult => {
  if (!isRecord(payload) || typeof payload.requestid !== 'string') {
    throw new PinningServiceError('The pinning service returned an unexpected response.', 'invalid_response')
  }
  return { requestId: payload.requestid, status: toPinStatus(payload.status) }
}

const authHeaders = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/json',
})

const request = async (url: string, init: RequestInit, token: string): Promise<unknown> => {
  let response: Response
  try {
    response = await fetch(url, { ...init, headers: { ...authHeaders(token), ...(init.headers ?? {}) } })
  } catch {
    throw new PinningServiceError('Could not reach the pinning service.', 'network')
  }
  if (response.status === 401 || response.status === 403) {
    throw new PinningServiceError('The pinning service rejected the token.', 'unauthorized')
  }
  if (!response.ok) {
    throw new PinningServiceError(`The pinning service responded with ${response.status}.`, 'http')
  }
  try {
    return await response.json()
  } catch {
    throw new PinningServiceError('The pinning service returned invalid JSON.', 'invalid_response')
  }
}

/** `POST /pins` — asks the provider to pin an existing CID. */
export const pinCid = async (config: PinningProviderConfig, cid: string, name?: string): Promise<PinRequestResult> => {
  const endpoint = normalizeEndpoint(config.endpoint)
  const body: Record<string, unknown> = { cid }
  if (name) body.name = name
  const payload = await request(
    `${endpoint}/pins`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    config.token,
  )
  return parsePin(payload)
}

/** `GET /pins?cid=` — current pin status for a CID, or null when the provider has no pin for it. */
export const getPinStatus = async (config: PinningProviderConfig, cid: string): Promise<PinRequestResult | null> => {
  const endpoint = normalizeEndpoint(config.endpoint)
  const payload = await request(`${endpoint}/pins?cid=${encodeURIComponent(cid)}`, { method: 'GET' }, config.token)
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new PinningServiceError('The pinning service returned an unexpected response.', 'invalid_response')
  }
  const match = payload.results.find((item) => isRecord(item) && item.cid === cid) ?? payload.results[0]
  return match === undefined ? null : parsePin(match)
}

/** Polls `GET /pins?cid=` until the pin is `pinned`/`failed` or the attempt budget runs out. */
export const waitForPin = async (
  config: PinningProviderConfig,
  cid: string,
  options: { attempts?: number; intervalMs?: number; onStatus?: (status: PinStatus) => void } = {},
): Promise<PinStatus> => {
  const attempts = options.attempts ?? 10
  const intervalMs = options.intervalMs ?? 2_000
  let status: PinStatus = 'queued'
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await getPinStatus(config, cid)
    if (result) {
      status = result.status
      options.onStatus?.(status)
      if (status === 'pinned' || status === 'failed') return status
    }
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return status
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

const fromBase64 = (value: string): Uint8Array => {
  const binary = atob(value)
  const out = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) out[index] = binary.charCodeAt(index)
  return out
}

const deriveKey = async (passphrase: string, salt: Uint8Array): Promise<CryptoKey> => {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

interface EncryptedProvider {
  endpoint: string
  iv: string
  salt: string
  ciphertext: string
}

const isEncryptedProvider = (value: unknown): value is EncryptedProvider =>
  isRecord(value) &&
  typeof value.endpoint === 'string' &&
  typeof value.iv === 'string' &&
  typeof value.salt === 'string' &&
  typeof value.ciphertext === 'string'

/** Encrypts the token with a passphrase-derived key and stores it under the app namespace. */
export const persistProvider = async (config: PinningProviderConfig, passphrase: string): Promise<void> => {
  const endpoint = normalizeEndpoint(config.endpoint)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt)
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(config.token),
  )
  const record: EncryptedProvider = {
    endpoint,
    iv: toBase64(iv),
    salt: toBase64(salt),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
  } catch {
    throw new PinningServiceError('Could not save the pinning provider in this browser.', 'http')
  }
}

/** Decrypts a previously persisted provider; throws when the passphrase is wrong. */
export const loadPersistedProvider = async (passphrase: string): Promise<PinningProviderConfig> => {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    raw = null
  }
  if (raw === null) throw new PinningServiceError('No saved pinning provider was found.', 'decrypt')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new PinningServiceError('The saved pinning provider is corrupt.', 'decrypt')
  }
  if (!isEncryptedProvider(parsed)) throw new PinningServiceError('The saved pinning provider is corrupt.', 'decrypt')
  try {
    const key = await deriveKey(passphrase, fromBase64(parsed.salt))
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(parsed.iv) },
      key,
      fromBase64(parsed.ciphertext),
    )
    return { endpoint: parsed.endpoint, token: new TextDecoder().decode(plain) }
  } catch {
    throw new PinningServiceError('The passphrase did not unlock the saved pinning provider.', 'decrypt')
  }
}

/** Removes the persisted provider and any cached pin statuses. */
export const forgetPersistedProvider = (): void => {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable: nothing persisted to forget.
  }
}

/** In-memory provider store: the token never touches storage unless the user opts in. */
let memoryProvider: PinningProviderConfig | null = null
const pinStatusCache = new Map<string, PinStatus>()

export const pinningProviderStore = {
  get: (): PinningProviderConfig | null => memoryProvider,
  set: (config: PinningProviderConfig): void => {
    memoryProvider = { endpoint: normalizeEndpoint(config.endpoint), token: config.token }
  },
  /** Clears the in-memory token, the persisted record and every cached pin status. */
  forget: (): void => {
    memoryProvider = null
    pinStatusCache.clear()
    forgetPersistedProvider()
  },
  statusFor: (cid: string): PinStatus | undefined => pinStatusCache.get(cid),
  setStatus: (cid: string, status: PinStatus): void => {
    pinStatusCache.set(cid, status)
  },
}

/** "Also pin to my provider" flow: pins a CID with the stored provider and tracks its status. */
export const alsoPinToProvider = async (cid: string, name?: string): Promise<PinStatus> => {
  const config = memoryProvider
  if (!config) throw new PinningServiceError('Add a pinning provider first.', 'invalid_endpoint')
  pinStatusCache.set(cid, 'queued')
  const result = await pinCid(config, cid, name)
  pinStatusCache.set(cid, result.status)
  return result.status
}

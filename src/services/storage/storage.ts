/**
 * Typed, versioned, namespaced wrapper around `localStorage`.
 *
 * Every key lives under the `folder.` namespace and stores an envelope
 * `{ v: <schema version>, data: <value> }`. Each key declares its own schema
 * version and migrations, so old payloads are upgraded (or dropped) on read.
 * All access is guarded: storage can be unavailable (private mode, quota) and
 * corrupt payloads must never crash the app.
 */

export const STORAGE_NAMESPACE = 'folder.'

/** Friendly message shown when a write fails because the browser storage quota is full. */
export const QUOTA_EXCEEDED_MESSAGE =
  'This device is out of storage space. Clear cached data in Settings and try again.'

/** True when an error is a browser storage quota failure. */
export const isQuotaExceededError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { code?: unknown; name?: unknown }
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014
  )
}

/** Thrown by storage writes when the quota is exceeded, carrying a friendly message. */
export class StorageQuotaError extends Error {
  constructor(message = QUOTA_EXCEEDED_MESSAGE) {
    super(message)
    this.name = 'StorageQuotaError'
  }
}

export interface StorageKeyDefinition<T> {
  /** Schema version written for new values. */
  version: number
  /** Upgrade a payload from `fromVersion` to `fromVersion + 1`. */
  migrate?: (value: unknown, fromVersion: number) => unknown
  /** Reject payloads that do not match the expected shape. */
  validate: (value: unknown) => value is T
}

interface StorageEnvelope {
  v: number
  data: unknown
}

const isEnvelope = (value: unknown): value is StorageEnvelope =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { v?: unknown }).v === 'number' &&
  'data' in value

const getStore = (): Storage | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

const migrateTo = <T>(definition: StorageKeyDefinition<T>, envelope: StorageEnvelope): unknown => {
  let version = envelope.v
  let value: unknown = envelope.data
  while (version < definition.version) {
    if (!definition.migrate) return undefined
    value = definition.migrate(value, version)
    version += 1
  }
  return version === definition.version ? value : undefined
}

export interface StorageEntry<T> {
  clear: () => void
  /** Full namespaced key, e.g. `folder.wallet.connected`. */
  key: string
  read: () => T | null
  write: (value: T) => void
}

export const createStorageEntry = <T>(name: string, definition: StorageKeyDefinition<T>): StorageEntry<T> => {
  const key = `${STORAGE_NAMESPACE}${name}`

  const read = (): T | null => {
    const store = getStore()
    if (!store) return null
    let raw: string | null
    try {
      raw = store.getItem(key)
    } catch {
      return null
    }
    if (raw === null) return null
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return null
    }
    if (!isEnvelope(parsed)) return null
    const value = migrateTo(definition, parsed)
    return definition.validate(value) ? value : null
  }

  const write = (value: T) => {
    const store = getStore()
    if (!store) return
    try {
      store.setItem(key, JSON.stringify({ v: definition.version, data: value } satisfies StorageEnvelope))
    } catch (error) {
      if (isQuotaExceededError(error)) throw new StorageQuotaError()
      // Private mode or unavailable storage: the app keeps working without persistence.
    }
  }

  const clear = () => {
    const store = getStore()
    if (!store) return
    try {
      store.removeItem(key)
    } catch {
      // Nothing to do if storage is unavailable.
    }
  }

  return { clear, key, read, write }
}

/**
 * Wallet-scoped storage: every key is namespaced by account address so one account's
 * persisted data (activity, drafts, pending transactions, caches) can never be read by
 * another account, and can be purged in one call on disconnect.
 */
export interface ScopedStorage {
  /** Full namespaced key for a scoped name, e.g. `folder.wallet.<address>.activity`. */
  key: (name: string) => string
  /** Removes every key belonging to this address. Returns the number of keys removed. */
  purge: () => number
  /** Creates a typed, versioned entry scoped to this address. */
  entry: <T>(name: string, definition: StorageKeyDefinition<T>) => StorageEntry<T>
}

const scopedPrefix = (address: string) => `${STORAGE_NAMESPACE}wallet.${address}.`

export const scopedStorage = (address: string): ScopedStorage => {
  const prefix = scopedPrefix(address)
  return {
    key: (name) => `${prefix}${name}`,
    entry: (name, definition) => createStorageEntry(`wallet.${address}.${name}`, definition),
    purge: () => {
      const store = getStore()
      if (!store) return 0
      const keys: string[] = []
      try {
        for (let index = 0; index < store.length; index += 1) {
          const key = store.key(index)
          if (key && key.startsWith(prefix)) keys.push(key)
        }
      } catch {
        return 0
      }
      keys.forEach((key) => {
        try {
          store.removeItem(key)
        } catch {
          // Keep purging the remaining keys.
        }
      })
      return keys.length
    },
  }
}

/** Removes every namespaced key. Returns the number of keys removed. */
export const clearNamespacedStorage = (): number => {
  const store = getStore()
  if (!store) return 0
  const keys: string[] = []
  try {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (key && key.startsWith(STORAGE_NAMESPACE)) keys.push(key)
    }
  } catch {
    return 0
  }
  keys.forEach((key) => {
    try {
      store.removeItem(key)
    } catch {
      // Keep clearing the remaining keys.
    }
  })
  return keys.length
}

/** Deletes every IndexedDB database this origin can see. Returns the number removed. */
export const clearIndexedDbCaches = async (): Promise<number> => {
  if (typeof indexedDB === 'undefined') return 0
  const factory = indexedDB as IDBFactory & { databases?: () => Promise<IDBDatabaseInfo[]> }
  if (typeof factory.databases !== 'function') return 0
  let databases: IDBDatabaseInfo[]
  try {
    databases = await factory.databases()
  } catch {
    return 0
  }
  const names = databases
    .map((database) => database.name)
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
  const results = await Promise.all(
    names.map(
      (name) =>
        new Promise<boolean>((resolve) => {
          try {
            const request = indexedDB.deleteDatabase(name)
            request.onsuccess = () => resolve(true)
            request.onerror = () => resolve(false)
            request.onblocked = () => resolve(false)
          } catch {
            resolve(false)
          }
        }),
    ),
  )
  return results.filter(Boolean).length
}

/** Reads the raw namespaced keys currently present in localStorage. */
export const listNamespacedKeys = (): string[] => {
  const store = getStore()
  if (!store) return []
  const keys: string[] = []
  try {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (key && key.startsWith(STORAGE_NAMESPACE)) keys.push(key)
    }
  } catch {
    return []
  }
  return keys
}

/** Asks the browser to keep this origin's storage persistent. Resolves false when unsupported. */
export const requestPersistentStorage = async (): Promise<boolean> => {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

/** Privacy-safe reset: clears namespaced localStorage keys and IndexedDB caches. */
export const clearAllLocalData = async (): Promise<{ indexedDb: number; localStorage: number }> => {
  const localStorageCount = clearNamespacedStorage()
  const indexedDbCount = await clearIndexedDbCaches()
  return { indexedDb: indexedDbCount, localStorage: localStorageCount }
}

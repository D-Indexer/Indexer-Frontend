import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { isTransactionInFlight, onTransactionsIdle } from '@/services/transactionActivity'

/**
 * Version-skew recovery (issue #386).
 *
 * After a deploy, a tab that is still open can request hashed chunks that no longer exist. The
 * lazy import then fails with a chunk-load error. `lazyWithRecovery` checks `version.json` (emitted
 * at build time, see `vite.config.ts`) and, when the deployed commit differs from the one this
 * bundle was built from, reloads the page once so it picks up the new chunks.
 */

/** Commit this bundle was built from, injected by `vite.config.ts`. */
declare const __BUILD_COMMIT__: string
const CURRENT_COMMIT = typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : 'unknown'

/** sessionStorage key holding the deployed commit we already reloaded for (loop guard). */
export const VERSION_SKEW_RELOAD_KEY = 'folder:version-skew-reload'

const CHUNK_ERROR_MESSAGES = [
  /Failed to fetch dynamically imported module/i, // Chromium
  /error loading dynamically imported module/i, // Firefox
  /Importing a module script failed/i, // Safari
  /Unable to preload CSS/i, // Vite CSS preload
  /Loading chunk [\w-]+ failed/i, // webpack-style wording
]

/** True when a lazy import failed because its chunk could not be fetched (typically after a deploy). */
export const isChunkLoadError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false
  const { name, message } = error as { name?: unknown; message?: unknown }
  if (name === 'ChunkLoadError') return true
  return typeof message === 'string' && CHUNK_ERROR_MESSAGES.some((pattern) => pattern.test(message))
}

/** Commit recorded in the deployed `version.json`, or null when it cannot be read. */
const fetchDeployedCommit = async (): Promise<string | null> => {
  try {
    const url = new URL(`${import.meta.env.BASE_URL}version.json`, window.location.href)
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    const body = (await response.json()) as { commit?: unknown }
    return typeof body.commit === 'string' ? body.commit : null
  } catch {
    return null
  }
}

const readReloadedFor = (): string | null => {
  try {
    return sessionStorage.getItem(VERSION_SKEW_RELOAD_KEY)
  } catch {
    return null
  }
}

const writeReloadedFor = (commit: string) => {
  try {
    sessionStorage.setItem(VERSION_SKEW_RELOAD_KEY, commit)
  } catch {
    // Storage can be unavailable (private mode, quota); the reload still proceeds once.
  }
}

export type RecoveryOutcome = 'not-skewed' | 'already-reloaded' | 'reloading' | 'deferred'

/**
 * Reloads the page once when the deployed commit differs from this bundle's commit.
 * A reload waits while a transaction is in flight. Returns what happened.
 */
export const recoverFromVersionSkew = async (): Promise<RecoveryOutcome> => {
  const deployed = await fetchDeployedCommit()
  if (deployed === null || deployed === CURRENT_COMMIT) return 'not-skewed'
  if (readReloadedFor() === deployed) return 'already-reloaded'

  writeReloadedFor(deployed)
  const reload = () => window.location.reload()
  if (isTransactionInFlight()) {
    onTransactionsIdle(reload)
    return 'deferred'
  }
  reload()
  return 'reloading'
}

/**
 * Wraps a dynamic-import factory so a chunk-load error first runs `recoverFromVersionSkew`.
 * The original error is still thrown, so genuine failures surface as before.
 */
export const withVersionSkewRecovery =
  <M>(factory: () => Promise<M>): (() => Promise<M>) =>
  () =>
    factory().catch(async (error: unknown) => {
      if (!isChunkLoadError(error)) throw error
      await recoverFromVersionSkew()
      throw error
    })

/** `React.lazy` with version-skew recovery for route and layout chunks. */
export const lazyWithRecovery = <P extends object>(
  factory: () => Promise<{ default: ComponentType<P> }>,
): LazyExoticComponent<ComponentType<P>> => lazy(withVersionSkewRecovery(factory))

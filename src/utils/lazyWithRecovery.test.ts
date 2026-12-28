import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { beginTransaction, endTransaction, resetTransactionActivity } from '@/services/transactionActivity'
import {
  isChunkLoadError,
  recoverFromVersionSkew,
  VERSION_SKEW_RELOAD_KEY,
  withVersionSkewRecovery,
} from './lazyWithRecovery'

/** Commit injected by vite.config.ts `define`. */
declare const __BUILD_COMMIT__: string

const chunkError = () => new TypeError('Failed to fetch dynamically imported module: https://example.test/assets/Page-abc.js')

const mockVersionJson = (commit: string) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify({ commit, builtAt: '2026-01-01T00:00:00.000Z' }), { status: 200 }))

describe('isChunkLoadError', () => {
  it('recognises browser chunk-load messages and webpack-style ChunkLoadError', () => {
    expect(isChunkLoadError(chunkError())).toBe(true)
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: /a.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    const named = new Error('boom')
    named.name = 'ChunkLoadError'
    expect(isChunkLoadError(named)).toBe(true)
  })

  it('ignores ordinary errors and non-objects', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })
})

describe('recoverFromVersionSkew', () => {
  const reload = vi.fn()

  beforeEach(() => {
    resetTransactionActivity()
    reload.mockReset()
    vi.stubGlobal('location', { href: 'https://example.test/app/', reload })
    sessionStorage.clear()
  })

  afterEach(() => {
    resetTransactionActivity()
  })

  it('does nothing when the deployed commit matches this bundle', async () => {
    vi.stubGlobal('fetch', mockVersionJson(__BUILD_COMMIT__))

    await expect(recoverFromVersionSkew()).resolves.toBe('not-skewed')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does nothing when version.json cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))

    await expect(recoverFromVersionSkew()).resolves.toBe('not-skewed')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads once when the deployed commit differs', async () => {
    vi.stubGlobal('fetch', mockVersionJson('0000000000000000000000000000000000000000'))

    await expect(recoverFromVersionSkew()).resolves.toBe('reloading')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(VERSION_SKEW_RELOAD_KEY)).toBe('0000000000000000000000000000000000000000')
  })

  it('does not reload again for the same deployed commit (no reload loop)', async () => {
    const deployed = '1111111111111111111111111111111111111111'
    sessionStorage.setItem(VERSION_SKEW_RELOAD_KEY, deployed)
    vi.stubGlobal('fetch', mockVersionJson(deployed))

    await expect(recoverFromVersionSkew()).resolves.toBe('already-reloaded')
    expect(reload).not.toHaveBeenCalled()
  })

  it('defers the reload until an in-flight transaction settles', async () => {
    vi.stubGlobal('fetch', mockVersionJson('2222222222222222222222222222222222222222'))
    beginTransaction()

    await expect(recoverFromVersionSkew()).resolves.toBe('deferred')
    expect(reload).not.toHaveBeenCalled()

    endTransaction()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('withVersionSkewRecovery', () => {
  const reload = vi.fn()

  beforeEach(() => {
    resetTransactionActivity()
    reload.mockReset()
    vi.stubGlobal('location', { href: 'https://example.test/app/', reload })
    sessionStorage.clear()
  })

  it('resolves with the module when the import succeeds', async () => {
    const module = { default: () => null }
    await expect(withVersionSkewRecovery(async () => module)()).resolves.toBe(module)
    expect(reload).not.toHaveBeenCalled()
  })

  it('rethrows the original chunk error after triggering recovery', async () => {
    vi.stubGlobal('fetch', mockVersionJson('3333333333333333333333333333333333333333'))
    const error = chunkError()

    await expect(withVersionSkewRecovery(() => Promise.reject(error))()).rejects.toBe(error)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('rethrows non-chunk errors without checking the version', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const error = new Error('render failed')

    await expect(withVersionSkewRecovery(() => Promise.reject(error))()).rejects.toBe(error)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })
})

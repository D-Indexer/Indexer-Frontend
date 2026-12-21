import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TESTNET_PASSPHRASE } from '@/services/stellar/network'
import { useWalletStore } from '@/store'
import { FRAMED_BLOCK_REASON, isFramed, useWalletGuard } from './useWalletGuard'

vi.mock('@/config/env', () => ({ env: { demoMode: false } }))

const ADDRESS = 'GAPAMTTVHB7RZ5DQHEINZN3GQYRCXXWNCQNQSY5YAU6RKQUYX2QJT2CM'
const originalTop = Object.getOwnPropertyDescriptor(window, 'top')

/** Makes `window.top` a different window object, as it is when the app is framed. */
const frame = () => Object.defineProperty(window, 'top', { configurable: true, value: {} })

describe('useWalletGuard framing', () => {
  afterEach(() => {
    if (originalTop) Object.defineProperty(window, 'top', originalTop)
  })

  const connectTestnet = () =>
    useWalletStore.setState({
      address: ADDRESS,
      network: 'TESTNET',
      networkPassphrase: TESTNET_PASSPHRASE,
      status: 'connected',
    })

  it('is not framed when window.top is window.self', () => {
    expect(isFramed()).toBe(false)
  })

  it('reports the wallet as ready when connected on testnet and not framed', () => {
    connectTestnet()
    const { result } = renderHook(() => useWalletGuard())
    expect(result.current.blockedReason).toBeNull()
    expect(result.current.ready).toBe(true)
  })

  it('blocks every write action when framed, even with a connected testnet wallet', () => {
    connectTestnet()
    frame()
    expect(isFramed()).toBe(true)

    const { result } = renderHook(() => useWalletGuard())
    expect(result.current.ready).toBe(false)
    expect(result.current.blockedReason).toBe(FRAMED_BLOCK_REASON)
  })
})

import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'
import { NETWORKS } from './networks'

const CONTRACT = 'CDDQK74SMH4RB4HYLHM6BYZPTAMDMRISHW5Q274KADVZVFD57K43O6KV'
const base = { VITE_API_URL: 'http://localhost:3000', VITE_FOLDER_CONTRACT_ID: CONTRACT }

describe('parseEnv network selection', () => {
  it.each(['testnet', 'futurenet'] as const)('accepts %s with its descriptor defaults', (network) => {
    const { config, errors } = parseEnv({ ...base, VITE_STELLAR_NETWORK: network })
    expect(errors).toEqual([])
    expect(config.stellarNetwork).toBe(network)
    expect(config.stellarNetworkPassphrase).toBe(NETWORKS[network].passphrase)
    expect(config.sorobanRpcUrl).toBe(NETWORKS[network].defaultRpc)
    expect(config.explorer).toBe('stellar.expert')
  })

  it('accepts standalone with the Quickstart passphrase, RPC and no explorer', () => {
    const { config, errors } = parseEnv({ ...base, VITE_STELLAR_NETWORK: 'standalone' })
    expect(errors).toEqual([])
    expect(config.stellarNetwork).toBe('standalone')
    expect(config.stellarNetworkPassphrase).toBe('Standalone Network ; February 2017')
    expect(config.sorobanRpcUrl).toBe('http://localhost:8000/soroban/rpc')
    expect(config.explorer).toBe('none')
  })

  it('lets an explicit VITE_SOROBAN_RPC_URL override the network RPC', () => {
    const { config } = parseEnv({ ...base, VITE_STELLAR_NETWORK: 'standalone', VITE_SOROBAN_RPC_URL: 'http://127.0.0.1:8000/soroban/rpc' })
    expect(config.sorobanRpcUrl).toBe('http://127.0.0.1:8000/soroban/rpc')
  })

  it('rejects an unknown network', () => {
    const { errors } = parseEnv({ ...base, VITE_STELLAR_NETWORK: 'mainnet' })
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_STELLAR_NETWORK'])
  })

  it('refuses standalone in production builds', () => {
    const { errors } = parseEnv({ ...base, VITE_STELLAR_NETWORK: 'standalone', PROD: true })
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_STELLAR_NETWORK'])
  })

  it('still accepts testnet and futurenet in production builds', () => {
    expect(parseEnv({ ...base, VITE_STELLAR_NETWORK: 'testnet', PROD: true }).errors).toEqual([])
    expect(parseEnv({ ...base, VITE_STELLAR_NETWORK: 'futurenet', PROD: true }).errors).toEqual([])
  })
})

describe('parseEnv custom passphrase', () => {
  it('uses a custom passphrase on standalone', () => {
    const { config, errors } = parseEnv({
      ...base,
      VITE_STELLAR_NETWORK: 'standalone',
      VITE_STELLAR_NETWORK_PASSPHRASE: 'My Local Network ; 2026',
    })
    expect(errors).toEqual([])
    expect(config.stellarNetworkPassphrase).toBe('My Local Network ; 2026')
  })

  it('rejects a different passphrase on testnet', () => {
    const { errors } = parseEnv({ ...base, VITE_STELLAR_NETWORK_PASSPHRASE: 'Something Else' })
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_STELLAR_NETWORK_PASSPHRASE'])
  })
})

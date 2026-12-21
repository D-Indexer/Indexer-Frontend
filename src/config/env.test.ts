import { describe, expect, it } from 'vitest'
import { isContractId, parseEnv } from './env'

const CONTRACT = 'CDDQK74SMH4RB4HYLHM6BYZPTAMDMRISHW5Q274KADVZVFD57K43O6KV'

describe('parseEnv', () => {
  it('accepts a complete testnet configuration and applies defaults', () => {
    const { config, errors } = parseEnv({ VITE_API_URL: 'http://localhost:3000/', VITE_FOLDER_CONTRACT_ID: CONTRACT })
    expect(errors).toEqual([])
    expect(config).toEqual({
      apiUrl: 'http://localhost:3000',
      demoMode: false,
      errorReportingDsn: '',
      explorer: 'stellar.expert',
      folderContractId: CONTRACT,
      ipfsDevKuboApi: '',
      ipfsGatewayUrl: 'https://ipfs.io/ipfs',
      ipfsMaxConcurrency: 4,
      ipfsSubdomainGateway: '',
      rumEndpoint: '',
      rumSampleRate: 1,
      sorobanRpcUrl: 'https://soroban-testnet.stellar.org',
      sorobanRpcUrls: ['https://soroban-testnet.stellar.org'],
      sponsorEnabled: false,
      stellarNetwork: 'testnet',
      stellarNetworkPassphrase: 'Test SDF Network ; September 2015',
      webAuthEndpoint: '',
      webAuthSigningKey: '',
    })
  })

  it('applies the futurenet defaults when VITE_STELLAR_NETWORK=futurenet', () => {
    const { config, errors } = parseEnv({ VITE_API_URL: 'http://localhost:3000', VITE_FOLDER_CONTRACT_ID: CONTRACT, VITE_STELLAR_NETWORK: 'futurenet' })
    expect(errors).toEqual([])
    expect(config.sorobanRpcUrl).toBe('https://rpc-futurenet.stellar.org')
    expect(config.explorer).toBe('stellar.expert')
  })

  it('accepts standalone with the Quickstart defaults and no explorer', () => {
    const { config, errors } = parseEnv({ VITE_API_URL: 'http://localhost:3000', VITE_FOLDER_CONTRACT_ID: CONTRACT, VITE_STELLAR_NETWORK: 'standalone' })
    expect(errors).toEqual([])
    expect(config.stellarNetwork).toBe('standalone')
    expect(config.stellarNetworkPassphrase).toBe('Standalone Network ; February 2017')
    expect(config.sorobanRpcUrl).toBe('http://localhost:8000/soroban/rpc')
    expect(config.explorer).toBe('none')
  })

  it('accepts a custom passphrase only on standalone', () => {
    const base = { VITE_API_URL: 'http://localhost:3000', VITE_FOLDER_CONTRACT_ID: CONTRACT }
    const standalone = parseEnv({ ...base, VITE_STELLAR_NETWORK: 'standalone', VITE_STELLAR_NETWORK_PASSPHRASE: 'My Local Net ; 2026' })
    expect(standalone.errors).toEqual([])
    expect(standalone.config.stellarNetworkPassphrase).toBe('My Local Net ; 2026')

    const testnet = parseEnv({ ...base, VITE_STELLAR_NETWORK_PASSPHRASE: 'My Local Net ; 2026' })
    expect(testnet.errors.map((issue) => issue.variable)).toEqual(['VITE_STELLAR_NETWORK_PASSPHRASE'])
  })

  it('refuses standalone in production builds', () => {
    const { errors } = parseEnv({ VITE_API_URL: 'http://localhost:3000', VITE_FOLDER_CONTRACT_ID: CONTRACT, VITE_STELLAR_NETWORK: 'standalone', PROD: true })
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_STELLAR_NETWORK'])
  })

  it('reports every missing required variable', () => {
    const { errors } = parseEnv({})
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_API_URL', 'VITE_FOLDER_CONTRACT_ID'])
  })

  it('does not require the backend or contract in demo mode', () => {
    const { config, errors } = parseEnv({ VITE_DEMO_MODE: 'true' })
    expect(errors).toEqual([])
    expect(config.demoMode).toBe(true)
  })

  it('parses an ordered provider list and keeps the single URL as a fallback', () => {
    const { config, errors } = parseEnv({
      VITE_API_URL: 'http://localhost:3000',
      VITE_FOLDER_CONTRACT_ID: CONTRACT,
      VITE_SOROBAN_RPC_URLS: ' https://a.example/rpc/ , https://b.example/rpc,https://a.example/rpc',
    })
    expect(errors).toEqual([])
    expect(config.sorobanRpcUrls).toEqual([
      'https://a.example/rpc',
      'https://b.example/rpc',
      'https://soroban-testnet.stellar.org',
    ])
  })

  it('rejects a malformed entry in the provider list', () => {
    const { errors } = parseEnv({
      VITE_API_URL: 'http://localhost:3000',
      VITE_FOLDER_CONTRACT_ID: CONTRACT,
      VITE_SOROBAN_RPC_URLS: 'https://a.example/rpc,not-a-url',
    })
    expect(errors.map((issue) => issue.variable)).toEqual(['VITE_SOROBAN_RPC_URLS'])
  })

  it('rejects malformed values', () => {    const { errors } = parseEnv({
      VITE_API_URL: 'localhost:3000',
      VITE_FOLDER_CONTRACT_ID: 'your_contract_id_here',
      VITE_STELLAR_NETWORK: 'mainnet',
      VITE_IPFS_GATEWAY_URL: 'ftp://gateway',
    })
    expect(errors.map((issue) => issue.variable)).toEqual([
      'VITE_API_URL',
      'VITE_FOLDER_CONTRACT_ID',
      'VITE_STELLAR_NETWORK',
      'VITE_IPFS_GATEWAY_URL',
    ])
  })
})

describe('isContractId', () => {
  it('validates the strkey shape', () => {
    expect(isContractId(CONTRACT)).toBe(true)
    expect(isContractId(`G${CONTRACT.slice(1)}`)).toBe(false)
    expect(isContractId(CONTRACT.slice(0, -1))).toBe(false)
  })
})

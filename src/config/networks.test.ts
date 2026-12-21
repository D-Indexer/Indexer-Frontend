import { describe, expect, it } from 'vitest'
import { NETWORKS, STELLAR_NETWORKS, isStellarNetwork } from './networks'

describe('network descriptors', () => {
  it('lists every descriptor', () => {
    expect([...STELLAR_NETWORKS].sort()).toEqual(['futurenet', 'standalone', 'testnet'])
  })

  it('pins the public testnet descriptor', () => {
    expect(NETWORKS.testnet).toMatchObject({
      passphrase: 'Test SDF Network ; September 2015',
      friendbotUrl: 'https://friendbot.stellar.org',
      defaultRpc: 'https://soroban-testnet.stellar.org',
      explorer: 'stellar.expert',
      allowsCustomPassphrase: false,
      allowedInProduction: true,
    })
  })

  it('pins the public futurenet descriptor', () => {
    expect(NETWORKS.futurenet).toMatchObject({
      passphrase: 'Test SDF Future Network ; October 2022',
      friendbotUrl: 'https://friendbot-futurenet.stellar.org',
      defaultRpc: 'https://rpc-futurenet.stellar.org',
      explorer: 'stellar.expert',
      allowsCustomPassphrase: false,
      allowedInProduction: true,
    })
  })

  it('pins the local standalone descriptor to Quickstart defaults', () => {
    expect(NETWORKS.standalone).toMatchObject({
      passphrase: 'Standalone Network ; February 2017',
      friendbotUrl: 'http://localhost:8000/friendbot',
      defaultRpc: 'http://localhost:8000/soroban/rpc',
      explorer: 'none',
      allowsCustomPassphrase: true,
      allowedInProduction: false,
    })
  })

  it('gives every descriptor a label and well-formed URLs', () => {
    for (const [name, descriptor] of Object.entries(NETWORKS)) {
      expect(descriptor.label, name).not.toBe('')
      expect(descriptor.passphrase, name).not.toBe('')
      expect(() => new URL(descriptor.friendbotUrl), name).not.toThrow()
      expect(() => new URL(descriptor.defaultRpc), name).not.toThrow()
    }
  })

  it('only allows standalone in non-production and only standalone takes a custom passphrase', () => {
    const local = STELLAR_NETWORKS.filter((name) => !NETWORKS[name].allowedInProduction)
    const custom = STELLAR_NETWORKS.filter((name) => NETWORKS[name].allowsCustomPassphrase)
    expect(local).toEqual(['standalone'])
    expect(custom).toEqual(['standalone'])
  })
})

describe('isStellarNetwork', () => {
  it('accepts the three supported networks', () => {
    expect(isStellarNetwork('testnet')).toBe(true)
    expect(isStellarNetwork('futurenet')).toBe(true)
    expect(isStellarNetwork('standalone')).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isStellarNetwork('mainnet')).toBe(false)
    expect(isStellarNetwork('')).toBe(false)
  })
})

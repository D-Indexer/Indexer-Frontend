/**
 * Per-network descriptors. `env.ts` uses them to validate `VITE_STELLAR_NETWORK` and derive defaults;
 * `services/stellar/network.ts` and `friendbotService.ts` read the passphrase, Friendbot and explorer from here.
 *
 * `standalone` is a local Stellar Quickstart container. It is for development only: `parseEnv` refuses it in
 * production builds.
 */
export type StellarNetwork = 'testnet' | 'futurenet' | 'standalone'

export interface NetworkDescriptor {
  /** Human-readable name used in UI copy. */
  label: string
  /** Default network passphrase. Standalone may override it with `VITE_STELLAR_NETWORK_PASSPHRASE`. */
  passphrase: string
  /** Friendbot faucet used to fund accounts on this network. */
  friendbotUrl: string
  /** Soroban RPC used when `VITE_SOROBAN_RPC_URL` is unset. */
  defaultRpc: string
  /** Explorer used when `VITE_EXPLORER` is unset. `none` for networks no public explorer indexes. */
  explorer: 'stellar.expert' | 'none'
  /** Whether a custom passphrase may be supplied. */
  allowsCustomPassphrase: boolean
  /** Whether the network may be used in production builds. */
  allowedInProduction: boolean
}

export const NETWORKS: Record<StellarNetwork, NetworkDescriptor> = {
  testnet: {
    label: 'Testnet',
    passphrase: 'Test SDF Network ; September 2015',
    friendbotUrl: 'https://friendbot.stellar.org',
    defaultRpc: 'https://soroban-testnet.stellar.org',
    explorer: 'stellar.expert',
    allowsCustomPassphrase: false,
    allowedInProduction: true,
  },
  futurenet: {
    label: 'Futurenet',
    passphrase: 'Test SDF Future Network ; October 2022',
    friendbotUrl: 'https://friendbot-futurenet.stellar.org',
    defaultRpc: 'https://rpc-futurenet.stellar.org',
    explorer: 'stellar.expert',
    allowsCustomPassphrase: false,
    allowedInProduction: true,
  },
  standalone: {
    label: 'Standalone (local Quickstart)',
    passphrase: 'Standalone Network ; February 2017',
    friendbotUrl: 'http://localhost:8000/friendbot',
    defaultRpc: 'http://localhost:8000/soroban/rpc',
    explorer: 'none',
    allowsCustomPassphrase: true,
    allowedInProduction: false,
  },
}

export const STELLAR_NETWORKS = Object.keys(NETWORKS) as StellarNetwork[]

export const isStellarNetwork = (value: string): value is StellarNetwork =>
  (STELLAR_NETWORKS as string[]).includes(value)

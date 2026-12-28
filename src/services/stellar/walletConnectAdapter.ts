import { env } from '@/config/env'
import { walletConnectSessionEntry } from '@/services/storage/keys'
import type { WalletNetwork, WalletProvider, WalletSnapshot } from './freighterWallet'
import { WalletError } from './freighterWallet'

/**
 * WalletConnect v2 adapter for mobile wallets (LOBSTR, xBull, …).
 *
 * The `@walletconnect/*` SDK is heavy, so it is imported dynamically: this module
 * stays tiny and the SDK lands in its own chunk, only fetched when the user picks
 * WalletConnect. The session topic is persisted so a reload restores the session.
 */

const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015'

interface SessionNamespace {
  accounts: string[]
  chains: string[]
}

interface SignClientLike {
  session: { getAll: () => { topic: string; namespaces: Record<string, SessionNamespace> }[] }
  connect: (params: {
    requiredNamespaces: Record<string, { chains: string[]; methods: string[]; events: string[] }>
  }) => Promise<{ uri?: string; approval: () => Promise<{ topic: string; namespaces: Record<string, SessionNamespace> }> }>
  request: (params: { topic: string; chainId: string; request: { method: string; params: unknown } }) => Promise<unknown>
  disconnect: (params: { topic: string; reason: { code: number; message: string } }) => Promise<void>
  on: (event: string, handler: (payload: { topic: string }) => void) => void
}

const CHAIN_ID = 'stellar:testnet'
const METHODS = ['stellar_signXDR', 'stellar_signAndSubmitXDR']

let clientPromise: Promise<SignClientLike> | null = null

const loadClient = (): Promise<SignClientLike> => {
  if (!clientPromise) {
    clientPromise = (async () => {
      const projectId = env.walletConnectProjectId
      if (!projectId) {
        throw new WalletError('WalletConnect is not configured.', 'not_installed')
      }
      const { Core } = await import('@walletconnect/core')
      const { SignClient } = await import('@walletconnect/sign-client')
      const core = new Core({ projectId })
      return (await SignClient.init({
        core,
        projectId,
        metadata: {
          name: 'Folder',
          description: 'Folder portfolio indexer',
          url: typeof window === 'undefined' ? 'https://folder.local' : window.location.origin,
          icons: [],
        },
      })) as unknown as SignClientLike
    })()
  }
  return clientPromise
}

const addressFromNamespace = (namespaces: Record<string, SessionNamespace>): string | null => {
  const account = namespaces.stellar?.accounts?.[0]
  if (!account) return null
  // CAIP-10: `stellar:testnet:G...`
  const parts = account.split(':')
  return parts.length >= 3 ? parts.slice(2).join(':') : null
}

const network = (): WalletNetwork => ({ network: 'TESTNET', networkPassphrase: TESTNET_PASSPHRASE })

const activeTopic = (): string | null => walletConnectSessionEntry.read()

const snapshotFor = async (client: SignClientLike, topic: string): Promise<WalletSnapshot | null> => {
  const session = client.session.getAll().find((entry) => entry.topic === topic)
  const address = session ? addressFromNamespace(session.namespaces) : null
  return address ? { address, ...network() } : null
}

export interface WalletConnectPairing {
  /** `wc:` URI to render as a QR code or deep link. */
  uri: string
  /** Resolves once the mobile wallet approves the session. */
  approval: Promise<WalletSnapshot>
}

/** Starts a pairing request and returns the URI to display while the wallet approves. */
export const pairWalletConnect = async (): Promise<WalletConnectPairing> => {
  const client = await loadClient()
  const { uri, approval } = await client.connect({
    requiredNamespaces: {
      stellar: { chains: [CHAIN_ID], methods: METHODS, events: ['accountsChanged'] },
    },
  })
  if (!uri) {
    throw new WalletError('WalletConnect did not return a pairing URI.', 'unknown')
  }
  return {
    uri,
    approval: approval().then((session) => {
      const address = addressFromNamespace(session.namespaces)
      if (!address) {
        throw new WalletError('The wallet did not share a Stellar address.', 'rejected')
      }
      walletConnectSessionEntry.write(session.topic)
      return { address, ...network() }
    }),
  }
}

export const walletConnectWallet: WalletProvider = {
  isInstalled: async () => Boolean(env.walletConnectProjectId),

  isAllowed: async () => activeTopic() !== null,

  connect: async (): Promise<WalletSnapshot> => {
    const { approval } = await pairWalletConnect()
    return approval
  },

  restore: async (): Promise<WalletSnapshot | null> => {
    const topic = activeTopic()
    if (!topic || !env.walletConnectProjectId) return null
    try {
      const client = await loadClient()
      const snapshot = await snapshotFor(client, topic)
      if (!snapshot) walletConnectSessionEntry.clear()
      return snapshot
    } catch {
      return null
    }
  },

  getNetwork: async (): Promise<WalletNetwork> => network(),

  signTransaction: async (xdr: string, address: string, networkPassphrase: string): Promise<string> => {
    const topic = activeTopic()
    if (!topic) throw new WalletError('No WalletConnect session. Pair a wallet first.', 'rejected')
    const client = await loadClient()
    const result = await client.request({
      topic,
      chainId: CHAIN_ID,
      request: { method: 'stellar_signXDR', params: { xdr, address, networkPassphrase } },
    })
    const signed = (result as { signedXDR?: string; signedTxXdr?: string } | null) ?? {}
    const signedXdr = signed.signedXDR ?? signed.signedTxXdr
    if (!signedXdr) throw new WalletError('The wallet did not return a signed transaction.', 'rejected')
    return signedXdr
  },

  watch: (onChange, intervalMs = 3000) => {
    let stopped = false
    const tick = async () => {
      if (stopped) return
      const snapshot = await walletConnectWallet.restore()
      if (snapshot) onChange(snapshot)
    }
    const timer = setInterval(() => void tick(), intervalMs)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  },
}

/** Ends the WalletConnect session and forgets the persisted topic. */
export const disconnectWalletConnect = async (): Promise<void> => {
  const topic = activeTopic()
  walletConnectSessionEntry.clear()
  if (!topic || !env.walletConnectProjectId) return
  try {
    const client = await loadClient()
    await client.disconnect({ topic, reason: { code: 6000, message: 'User disconnected' } })
  } catch {
    // Session already gone on the wallet side; the local topic is cleared regardless.
  }
}

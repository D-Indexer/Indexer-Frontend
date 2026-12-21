import { useEffect } from 'react'
import { Button, Identifier } from '@/components/ui'
import { env } from '@/config/env'
import { explorerLinks, freighterWallet } from '@/services'
import { isDemoMode } from '@/services/data/dataSourceFactory'
import { selectIsExpectedNetwork, useWalletStore } from '@/store'
import { NETWORKS } from '@/config/networks'

export const WalletButton = () => {
  const { address, connect, disconnect, error, network, restore, status, update } = useWalletStore()
  const onExpectedNetwork = useWalletStore(selectIsExpectedNetwork)
  const expectedLabel = NETWORKS[env.stellarNetwork].label

  useEffect(() => {
    if (!isDemoMode()) void restore()
  }, [restore])

  useEffect(() => {
    if (status !== 'connected') return undefined
    return freighterWallet.watch(update)
  }, [status, update])

  if (isDemoMode()) {
    return null
  }

  if (status === 'connected' && address) {
    return (
      <div className="wallet" aria-label="Connected wallet">
        <span className={onExpectedNetwork ? 'wallet__network' : 'wallet__network wallet__network--wrong'}>
          {onExpectedNetwork ? expectedLabel : `${network ?? 'Unknown'} (switch to ${expectedLabel})`}
        </span>
        <Identifier className="wallet__address" label="Wallet address" value={address} href={explorerLinks.account(address)} />
        <Button type="button" variant="secondary" onClick={disconnect}>
          Disconnect
        </Button>
      </div>
    )
  }

  return (
    <div className="wallet">
      <Button type="button" onClick={() => void connect()} disabled={status === 'connecting' || status === 'restoring'} aria-describedby={error ? 'wallet-error' : undefined}>
        {status === 'locked' ? 'Unlock Freighter, then connect' : status === 'not_installed' ? 'Install Freighter' : status === 'connecting' || status === 'restoring' ? 'Connecting…' : 'Connect Freighter'}
      </Button>
      {error ? (
        <p id="wallet-error" className="wallet__error" role="alert" aria-atomic="true">
          {error}
        </p>
      ) : null}
    </div>
  )
}

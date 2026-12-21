import { useEffect, useState } from 'react'
import { toApiError } from '@/services'
import { isAccountAddress, type AccountAddress } from '@/types/brands'
import { stellarService } from '@/services/stellar/stellarService'
import { useWalletStore } from '@/store'

export type AdminAccess =
  | { status: 'disconnected' }
  | { status: 'checking' }
  | { status: 'admin'; address: AccountAddress }
  | { status: 'forbidden' }
  | { status: 'error'; message: string }

/**
 * Resolves whether the connected wallet holds the admin role by calling `is_admin` on the contract.
 * Anything other than a confirmed `true` (including a failed read) keeps the admin console locked.
 */
export const useAdminAccess = (): AdminAccess => {
  const address = useWalletStore((state) => state.address)
  const [access, setAccess] = useState<AdminAccess>({ status: 'checking' })

  useEffect(() => {
    if (!address || !isAccountAddress(address)) {
      setAccess({ status: 'disconnected' })
      return
    }
    let cancelled = false
    setAccess({ status: 'checking' })
    stellarService.isAdmin(address).then(
      (isAdmin) => {
        if (!cancelled) setAccess(isAdmin ? { status: 'admin', address } : { status: 'forbidden' })
      },
      (error: unknown) => {
        if (!cancelled) setAccess({ status: 'error', message: toApiError(error).message })
      },
    )
    return () => {
      cancelled = true
    }
  }, [address])

  return access
}

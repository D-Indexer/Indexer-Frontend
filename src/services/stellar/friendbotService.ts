import { env } from '@/config/env'
import { NETWORKS } from '@/config/networks'
import type { AccountAddress } from '@/types/brands'

export class FriendbotError extends Error { constructor(message: string) { super(message); this.name = 'FriendbotError' } }
export const friendbotService = {
  fund: async (address: AccountAddress): Promise<void> => {
    const response = await fetch(`${NETWORKS[env.stellarNetwork].friendbotUrl}/?addr=${encodeURIComponent(address)}`)
    if (response.ok || response.status === 400) return // Friendbot already-funded responses are safe to resume from.
    throw new FriendbotError(`Friendbot could not fund this account (HTTP ${response.status}).`)
  },
}

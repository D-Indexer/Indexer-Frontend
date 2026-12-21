import { describeContractError } from '@/services/stellar/contractErrors'

/** Contract error codes from `contractErrors.ts`, mirrored here so the rules read clearly. */
export const CONTRACT_ERROR = {
  AdminAlreadyExists: 10,
  AdminNotFound: 11,
  CannotRemoveLastAdmin: 12,
} as const

/**
 * Client-side check before asking the wallet to sign `remove_admin`. Returns the catalogued message
 * to show when the removal would fail, or null when the contract call may proceed.
 */
export const getRemoveAdminBlockReason = (admins: readonly string[], target: string): string | null => {
  if (!admins.includes(target)) return describeContractError(CONTRACT_ERROR.AdminNotFound)
  if (admins.length <= 1) return describeContractError(CONTRACT_ERROR.CannotRemoveLastAdmin)
  return null
}

/** Client-side check before asking the wallet to sign `add_admin`. */
export const getAddAdminBlockReason = (admins: readonly string[], target: string): string | null =>
  admins.includes(target) ? describeContractError(CONTRACT_ERROR.AdminAlreadyExists) : null

/** Fill level of the template registry as a whole percentage, clamped to 0–100. */
export const templateCapacityPercent = (count: number, limit: number): number => {
  if (limit <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((count / limit) * 100)))
}

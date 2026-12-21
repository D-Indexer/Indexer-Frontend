import axios from 'axios'
import type { ApiError } from '@/types'
import { IpfsError } from '@/services/ipfs/ipfsService'
import { toApiError } from '@/services/http/errors'
import { TransactionError } from '@/services/stellar/stellarService'
import { WalletError } from '@/services/stellar/freighterWallet'
import { getErrorDefinition } from './catalog'

export const APP_ERROR_KINDS = ['tx', 'ipfs', 'wallet', 'http', 'config', 'unknown'] as const
export type AppErrorKind = (typeof APP_ERROR_KINDS)[number]

interface AppErrorBase {
  /** Human-readable message, safe to show in the UI. */
  message: string
  /** Stable catalog code, e.g. `FOLDER-TX-003`, when one applies. */
  code?: string
  /** Original thrown value, kept so diagnostics can walk the full cause chain. */
  cause?: unknown
}

/** Discriminated by `kind`, so consumers switch on the kind instead of re-running `instanceof` ladders. */
export type AppError =
  | (AppErrorBase & { kind: 'tx'; contractErrorCode?: number; hash?: string })
  | (AppErrorBase & { kind: 'ipfs'; reason?: string })
  | (AppErrorBase & { kind: 'wallet'; reason?: string })
  | (AppErrorBase & { kind: 'http'; status?: number; requestId?: string })
  | (AppErrorBase & { kind: 'config' })
  | (AppErrorBase & { kind: 'unknown' })

export const isAppError = (value: unknown): value is AppError =>
  typeof value === 'object' &&
  value !== null &&
  (APP_ERROR_KINDS as readonly string[]).includes((value as { kind?: unknown }).kind as string) &&
  typeof (value as { message?: unknown }).message === 'string'

const WALLET_CODES: Partial<Record<string, string>> = {
  not_installed: 'FOLDER-WALLET-001',
  rejected: 'FOLDER-WALLET-002',
}

/** Classifies any thrown value into an AppError. The original value is kept as `cause`. */
export const toAppError = (error: unknown): AppError => {
  if (isAppError(error)) return error

  if (error instanceof TransactionError) {
    return {
      kind: 'tx',
      message: error.message,
      code: error.code,
      contractErrorCode: error.options.contractErrorCode,
      hash: error.options.hash,
      cause: error,
    }
  }
  if (error instanceof IpfsError) {
    return { kind: 'ipfs', message: error.message, reason: error.code, cause: error }
  }
  if (error instanceof WalletError) {
    return { kind: 'wallet', message: error.message, code: WALLET_CODES[error.code], reason: error.code, cause: error }
  }
  if (axios.isAxiosError(error)) {
    // Reuses the HTTP classification so backend codes and messages stay identical.
    const api = toApiError(error)
    return { kind: 'http', message: api.message, code: api.code, status: api.status, requestId: api.requestId, cause: error }
  }
  if (error instanceof Error) {
    return { kind: 'unknown', message: error.message, cause: error }
  }
  return { kind: 'unknown', message: 'Unexpected error', cause: error }
}

/** The single place that turns an AppError into the `ApiError` shape the UI renders, using the error catalog for code and docs anchor. */
export const describeError = (error: AppError): ApiError => {
  const definition = error.code ? getErrorDefinition(error.code) : null
  const http = error.kind === 'http' ? error : undefined
  return {
    code: error.code,
    docsAnchor: definition?.docsAnchor ?? error.code?.toLowerCase(),
    message: error.message,
    requestId: http?.requestId,
    status: http?.status,
  }
}

/** Messages from the outermost error down through each `cause`, for diagnostics. */
export const causeChain = (error: unknown, limit = 10): string[] => {
  const chain: string[] = []
  const seen = new Set<unknown>()
  let current: unknown = error
  while (current !== undefined && current !== null && !seen.has(current) && chain.length < limit) {
    seen.add(current)
    if (current instanceof Error) {
      chain.push(`${current.name}: ${current.message}`)
      current = (current as { cause?: unknown }).cause
    } else {
      chain.push(String(current))
      break
    }
  }
  return chain
}

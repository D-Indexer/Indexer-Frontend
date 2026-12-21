/**
 * Branded identifier types. A branded value is a `string` at runtime, but TypeScript only lets it in
 * through a smart constructor (`parseX`) that validated it, so a raw string (or a CID passed where an
 * address is expected) does not compile where a brand is required.
 *
 * Validation mirrors the rules in `utils/validation.ts`, `services/ipfs/cid.ts` and `services/stellar`.
 */

import { StrKey } from '@stellar/stellar-sdk'
import { isValidContractCid } from '@/services/ipfs/cid'
import { toFolderName, validateFolderName } from '@/utils/validation'

declare const brand: unique symbol

export type Brand<T, B extends string> = T & { readonly [brand]: B }

/** Result of a smart constructor: either the branded value or a human-readable reason it was rejected. */
export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E }

/** `<label>.folder`, normalized (a bare `jane` becomes `jane.folder`). */
export type FolderName = Brand<string, 'FolderName'>
/** IPFS CID that passes the Folder contract's textual rules (CIDv0 `Qm…` or CIDv1 `ba…`). */
export type Cid = Brand<string, 'Cid'>
/** Stellar account address (`G…` Ed25519 public key). */
export type AccountAddress = Brand<string, 'AccountAddress'>
/** Stellar contract address (`C…`). */
export type ContractId = Brand<string, 'ContractId'>
/** Transaction hash: 64 hex characters. */
export type TxHash = Brand<string, 'TxHash'>

const TX_HASH_RE = /^[0-9a-fA-F]{64}$/

const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const err = <E extends string>(error: E): Result<never, E> => ({ ok: false, error })

/** Type guards: narrow a string to a brand in conditionals (e.g. to hide a link that would be invalid). */
export const isCid = (input: string): input is Cid => isValidContractCid(input)
export const isAccountAddress = (input: string): input is AccountAddress => StrKey.isValidEd25519PublicKey(input)

/** Unwraps a smart-constructor result, throwing its message on rejection. Use at boundaries where invalid input is a bug. */
export const unwrapBrand = <T>(result: Result<T>): T => {
  if (result.ok) return result.value
  throw new Error(result.error)
}

/** Accepts `jane` or `jane.folder`; returns the normalized `<label>.folder` name. */
export const parseFolderName = (input: string): Result<FolderName> => {
  const problem = validateFolderName(input)
  return problem === null ? ok(toFolderName(input) as FolderName) : err(problem)
}

export const parseCid = (input: string): Result<Cid> =>
  isCid(input) ? ok(input) : err('The CID is not a valid IPFS CID.')

export const parseAccountAddress = (input: string): Result<AccountAddress> =>
  isAccountAddress(input) ? ok(input) : err('The address is not a valid Stellar account address.')

export const parseContractId = (input: string): Result<ContractId> =>
  StrKey.isValidContract(input) ? ok(input as ContractId) : err('The value is not a valid Stellar contract ID.')

export const parseTxHash = (input: string): Result<TxHash> =>
  TX_HASH_RE.test(input) ? ok(input as TxHash) : err('The value is not a valid transaction hash.')

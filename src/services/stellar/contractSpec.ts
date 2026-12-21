import { contract, type xdr } from '@stellar/stellar-sdk'
import { env } from '@/config/env'
import { getNetworkPassphrase } from './network'

export type ContractSpec = contract.Spec

/**
 * Name prefixes of Folder contract view functions. The spec does not mark mutability, so this is a
 * listing convenience only: every call is simulated, never submitted, whatever the name.
 */
const VIEW_PREFIXES = ['get_', 'verify_', 'is_', 'has_', 'list_', 'count_']

export const isViewFunction = (name: string) => VIEW_PREFIXES.some((prefix) => name.startsWith(prefix))

/** Fetches the Folder contract spec from the deployed WASM via the SDK's contract client. */
export const loadFolderContractSpec = async (): Promise<ContractSpec> => {
  const client = await contract.Client.from({
    contractId: env.folderContractId,
    networkPassphrase: getNetworkPassphrase(),
    rpcUrl: env.sorobanRpcUrl,
  })
  return client.spec
}

/** Short label for a spec type, e.g. `scSpecTypeU32` → `U32`. */
export const specTypeName = (type: xdr.ScSpecTypeDef) => type.switch().name.replace('scSpecType', '')

const hexToBytes = (hex: string) => {
  const clean = hex.replace(/^0x/i, '')
  if (!/^([0-9a-f]{2})*$/i.test(clean)) throw new Error(`Expected hex bytes, got "${hex}".`)
  return Uint8Array.from(clean.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
}

/**
 * Converts one text field into the native value `Spec.funcArgsToScVals` expects for the given spec
 * type. Scalars are parsed directly; composite types (Vec, Map, Option, …) take JSON.
 */
export const parseArgValue = (typeName: string, raw: string): unknown => {
  const value = raw.trim()
  switch (typeName) {
    case 'Bool':
      if (value !== 'true' && value !== 'false') throw new Error('Expected true or false.')
      return value === 'true'
    case 'U32':
    case 'I32':
      return Number(value)
    case 'U64':
    case 'I64':
    case 'U128':
    case 'I128':
    case 'U256':
    case 'I256':
    case 'Timepoint':
    case 'Duration':
      return BigInt(value)
    case 'Bytes':
    case 'BytesN':
      return hexToBytes(value)
    case 'Address':
    case 'String':
    case 'Symbol':
      return value
    default:
      return JSON.parse(value)
  }
}

/** Serialises native values for display, rendering bigints as decimal strings. */
export const formatNative = (value: unknown) =>
  JSON.stringify(value, (_key, item: unknown) => (typeof item === 'bigint' ? item.toString() : item), 2) ?? 'undefined'

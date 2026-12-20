/**
 * Decodes the fee data of a confirmed Soroban transaction into a receipt that compares the
 * simulated (estimated) fee with what was actually charged, including the resource fee refund
 * and the inclusion fee. All arithmetic is done in stroops with `bigint` so no precision is lost.
 */

const STROOPS_PER_XLM = 10_000_000n

/** Formats a stroop amount as XLM without floating point (7 decimal places, trailing zeros trimmed). */
export const formatStroops = (stroops: bigint): string => {
  const negative = stroops < 0n
  const abs = negative ? -stroops : stroops
  const whole = abs / STROOPS_PER_XLM
  const fraction = (abs % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '')
  const body = fraction ? `${whole}.${fraction}` : `${whole}`
  return `${negative ? '-' : ''}${body} XLM`
}

/** Who paid the fee: the transaction source, or a fee-bump sponsor that paid on its behalf. */
export type FeePayerKind = 'source' | 'sponsored'

export interface FeeReceipt {
  /** Fee the simulation predicted (inclusion + resource), in stroops. */
  estimatedFee: bigint
  /** Inclusion fee actually charged (base fee × operations), in stroops. */
  inclusionFee: bigint
  /** Resource fee charged before the refund, in stroops. */
  resourceFee: bigint
  /** Resource fee refunded after execution, in stroops. */
  resourceFeeRefund: bigint
  /** Total fee charged by the network (`feeCharged`), in stroops. */
  feeCharged: bigint
  /** Address that paid the fee. */
  payer: string
  /** `sponsored` when a fee-bump transaction paid for another source account. */
  payerKind: FeePayerKind
  /** Source account of the inner transaction (differs from `payer` when sponsored). */
  source: string
}

/** Minimal shape of the Soroban RPC `getTransaction` response we read fee data from. */
export interface RawTransactionFeeData {
  feeMetaXdr?: unknown
  resultMetaXdr?: unknown
  resultXdr?: unknown
  envelopeXdr?: unknown
}

const toBigInt = (value: unknown): bigint => {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value))
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value)
  return 0n
}

/** Reads a numeric field from an xdr object that may expose it as a method or a plain property. */
const readField = (source: unknown, ...names: string[]): unknown => {
  if (!source || typeof source !== 'object') return undefined
  for (const name of names) {
    const candidate = (source as Record<string, unknown>)[name]
    if (typeof candidate === 'function') {
      try {
        const value = (candidate as () => unknown).call(source)
        if (value !== undefined && value !== null) return value
      } catch {
        // fall through to the next accessor
      }
    } else if (candidate !== undefined && candidate !== null) {
      return candidate
    }
  }
  return undefined
}

const readAddress = (source: unknown): string | null => {
  const value = readField(source, 'address')
  if (typeof value === 'string') return value
  const accountId = readField(value, 'accountId')
  if (typeof accountId === 'function') {
    try {
      return String((accountId as () => unknown).call(value))
    } catch {
      return null
    }
  }
  return null
}

/**
 * Extracts the fee receipt from a `getTransaction` response.
 *
 * `feeCharged` comes from the transaction result; the inclusion fee is the envelope fee
 * (base fee × operations, or the fee-bump fee when sponsored); the resource fee and its refund
 * come from the Soroban transaction meta. Returns `null` when the response carries no fee data.
 */
export const decodeFeeReceipt = (raw: RawTransactionFeeData): FeeReceipt | null => {
  const result = readField(raw.resultXdr, 'result')
  const feeChargedRaw = readField(result, 'feeCharged')
  if (feeChargedRaw === undefined) return null
  const feeCharged = toBigInt(feeChargedRaw)

  const envelope = readField(raw.envelopeXdr, 'v1')
  const tx = readField(envelope, 'tx')
  const feeBump = readField(envelope, 'feeBump')
  const innerTx = readField(feeBump, 'tx')
  const innerV1 = readField(innerTx, 'v1')
  const innerTxBody = readField(innerV1, 'tx')

  const sponsored = feeBump !== undefined && feeBump !== null
  const source = readAddress(readField(innerTxBody, 'sourceAccount') ?? readField(tx, 'sourceAccount')) ?? ''
  const payer = sponsored
    ? readAddress(readField(feeBump, 'feeSource')) ?? source
    : source

  const operations = readField(innerTxBody, 'operations') ?? readField(tx, 'operations')
  const operationCount = Array.isArray(operations) ? operations.length : 1
  const envelopeFee = toBigInt(readField(feeBump, 'fee') ?? readField(tx, 'fee'))
  const inclusionFee = sponsored ? envelopeFee : envelopeFee > 0n ? envelopeFee : BigInt(operationCount) * 100n

  const sorobanMeta = readField(readField(raw.resultMetaXdr, 'v3'), 'sorobanMeta')
  const resourceFee = toBigInt(readField(sorobanMeta, 'feeCharged'))
  const resourceFeeRefund = toBigInt(readField(sorobanMeta, 'refundableFee'))

  const estimatedFee = inclusionFee + resourceFee

  return {
    estimatedFee,
    inclusionFee,
    resourceFee,
    resourceFeeRefund,
    feeCharged,
    payer,
    payerKind: sponsored ? 'sponsored' : 'source',
    source,
  }
}

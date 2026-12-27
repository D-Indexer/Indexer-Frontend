/**
 * Skill endorsement attestations: verification and summarising.
 *
 * An attestation is a JSON document pinned to IPFS. It is trusted only when all of these hold:
 * - its CID is a raw CIDv1 whose hash matches the bytes we fetched (the CID is never recomputed
 *   from the JSON text, so formatting differences cannot change the result);
 * - it is an `endorsement` addressed to the subject whose public page lists its CID;
 * - its ed25519 signature by `endorser` is valid over the SEP-53 digest of the canonical JSON of
 *   the unsigned fields (the same bytes Freighter's `signMessage` signs);
 * - the endorser is a claimed folder owner.
 *
 * Abuse controls: the subject curates which CIDs are fetched at all (`PortfolioContent.endorsements`),
 * each endorser counts once per skill, and unverifiable or unclaimed attestations are dropped.
 */
import { Keypair, StrKey } from '@stellar/stellar-sdk'
import type { EndorsementAttestation } from '@/types'
import { canonicalizeJson } from '@/services/ipfs/canonicalJson'
import { isRawCidV1, verifyRawCidV1 } from '@/services/ipfs/cid'

export type UnsignedEndorsement = Omit<EndorsementAttestation, 'signature'>

export interface VerifiedEndorsement {
  cid: string
  attestation: EndorsementAttestation
}

export interface SkillEndorsements {
  skill: string
  count: number
  /** Distinct endorser addresses, in the order they were first seen. */
  endorsers: string[]
}

/** SEP-53 prefix used by Freighter's `signMessage`. */
const SEP53_PREFIX = 'Stellar Signed Message:\n'

/** Canonical message the endorser signs. Only the unsigned fields are included. */
export const endorsementMessage = (fields: UnsignedEndorsement): string =>
  canonicalizeJson({
    type: fields.type,
    subject: fields.subject,
    skill: fields.skill,
    endorser: fields.endorser,
    issuedAt: fields.issuedAt,
  })

const sep53Digest = async (message: string): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SEP53_PREFIX + message)))

export const isEndorsementAttestation = (value: unknown): value is EndorsementAttestation => {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    record.type === 'endorsement' &&
    typeof record.subject === 'string' &&
    typeof record.skill === 'string' &&
    typeof record.endorser === 'string' &&
    typeof record.issuedAt === 'string' &&
    typeof record.signature === 'string'
  )
}

/** True when `signature` is a valid ed25519 signature by `endorser` over the attestation's fields. */
export const verifyEndorsementSignature = async (attestation: EndorsementAttestation): Promise<boolean> => {
  if (!StrKey.isValidEd25519PublicKey(attestation.endorser)) return false
  try {
    const digest = await sep53Digest(endorsementMessage(attestation))
    const signature = Uint8Array.from(atob(attestation.signature), (char) => char.charCodeAt(0))
    return Keypair.fromPublicKey(attestation.endorser).verify(digest as Buffer, signature as Buffer)
  } catch {
    return false
  }
}

/**
 * Verifies one fetched attestation. `isClaimedFolder` decides whether the endorser owns a claimed
 * folder. Returns null whenever any check fails, so callers never see partially valid data.
 */
export const verifyEndorsement = async (
  input: { cid: string; bytes: Uint8Array; subject: string },
  isClaimedFolder: (address: string) => Promise<boolean>,
): Promise<VerifiedEndorsement | null> => {
  if (!isRawCidV1(input.cid) || !(await verifyRawCidV1(input.cid, input.bytes))) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(input.bytes))
  } catch {
    return null
  }
  if (!isEndorsementAttestation(parsed) || parsed.subject !== input.subject) return null
  if (!(await verifyEndorsementSignature(parsed))) return null
  if (!(await isClaimedFolder(parsed.endorser))) return null

  return { cid: input.cid, attestation: parsed }
}

/**
 * Verifies only the CIDs the subject listed. `fetchBytes` failures drop that CID rather than failing
 * the page. Duplicate CIDs are verified once.
 */
export const verifySubjectEndorsements = async (
  subject: string,
  cids: readonly string[],
  fetchBytes: (cid: string) => Promise<Uint8Array>,
  isClaimedFolder: (address: string) => Promise<boolean>,
): Promise<VerifiedEndorsement[]> => {
  const results = await Promise.all(
    [...new Set(cids)].map(async (cid) => {
      try {
        return await verifyEndorsement({ cid, bytes: await fetchBytes(cid), subject }, isClaimedFolder)
      } catch {
        return null
      }
    }),
  )
  return results.filter((result): result is VerifiedEndorsement => result !== null)
}

/** Groups verified endorsements by skill. An endorser counts once per skill; skills are compared case-insensitively. */
export const summarizeEndorsements = (verified: readonly VerifiedEndorsement[]): SkillEndorsements[] => {
  const bySkill = new Map<string, SkillEndorsements>()
  for (const { attestation } of verified) {
    const key = attestation.skill.trim().toLowerCase()
    const entry = bySkill.get(key) ?? { skill: attestation.skill.trim(), count: 0, endorsers: [] }
    if (!entry.endorsers.includes(attestation.endorser)) {
      entry.endorsers.push(attestation.endorser)
      entry.count += 1
    }
    bySkill.set(key, entry)
  }
  return [...bySkill.values()].sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
}

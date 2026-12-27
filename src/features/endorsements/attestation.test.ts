import { Keypair } from '@stellar/stellar-sdk'
import { describe, expect, it } from 'vitest'
import type { EndorsementAttestation } from '@/types'
import { computeRawCidV1 } from '@/services/ipfs/cid'
import {
  endorsementMessage,
  summarizeEndorsements,
  verifyEndorsement,
  verifySubjectEndorsements,
} from './attestation'

const SEP53_PREFIX = 'Stellar Signed Message:\n'

const sign = async (keypair: Keypair, fields: Omit<EndorsementAttestation, 'signature'>): Promise<EndorsementAttestation> => {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SEP53_PREFIX + endorsementMessage(fields))),
  )
  const signature = Buffer.from(keypair.sign(Buffer.from(digest))).toString('base64')
  return { ...fields, signature }
}

const pin = async (attestation: EndorsementAttestation) => {
  const bytes = new TextEncoder().encode(JSON.stringify(attestation))
  return { cid: await computeRawCidV1(bytes), bytes }
}

describe('endorsement attestations', () => {
  const subjectKey = Keypair.random()
  const endorserKey = Keypair.random()
  const subject = subjectKey.publicKey()
  const endorser = endorserKey.publicKey()
  const claimed = async (address: string) => address === endorser

  const fields = {
    type: 'endorsement' as const,
    subject,
    skill: 'Rust',
    endorser,
    issuedAt: '2026-01-01T00:00:00.000Z',
  }

  it('accepts a correctly signed attestation from a claimed endorser', async () => {
    const { cid, bytes } = await pin(await sign(endorserKey, fields))
    const result = await verifyEndorsement({ cid, bytes, subject }, claimed)
    expect(result?.attestation.skill).toBe('Rust')
    expect(result?.cid).toBe(cid)
  })

  it('rejects a tampered skill', async () => {
    const signed = await sign(endorserKey, fields)
    const { cid, bytes } = await pin({ ...signed, skill: 'Haskell' })
    expect(await verifyEndorsement({ cid, bytes, subject }, claimed)).toBeNull()
  })

  it('rejects an unclaimed endorser', async () => {
    const stranger = Keypair.random()
    const strangerFields = { ...fields, endorser: stranger.publicKey() }
    const { cid, bytes } = await pin(await sign(stranger, strangerFields))
    expect(await verifyEndorsement({ cid, bytes, subject }, claimed)).toBeNull()
  })

  it('rejects an attestation addressed to a different subject', async () => {
    const { cid, bytes } = await pin(await sign(endorserKey, fields))
    expect(await verifyEndorsement({ cid, bytes, subject: Keypair.random().publicKey() }, claimed)).toBeNull()
  })

  it('rejects bytes that do not match the CID', async () => {
    const { bytes } = await pin(await sign(endorserKey, fields))
    const other = await pin(await sign(endorserKey, { ...fields, skill: 'Go' }))
    expect(await verifyEndorsement({ cid: other.cid, bytes, subject }, claimed)).toBeNull()
  })

  it('only fetches the CIDs the subject listed, once each', async () => {
    const { cid, bytes } = await pin(await sign(endorserKey, fields))
    const fetched: string[] = []
    const result = await verifySubjectEndorsements(
      subject,
      [cid, cid],
      async (requested) => {
        fetched.push(requested)
        return bytes
      },
      claimed,
    )
    expect(fetched).toEqual([cid])
    expect(result).toHaveLength(1)
  })

  it('drops a CID whose fetch fails without failing the page', async () => {
    const result = await verifySubjectEndorsements(
      subject,
      ['bafkreibm6jg3ux5qumhcn2b3flc3tyu6dmlb4xa7u5bf44yegnrjhc4yeq'],
      async () => {
        throw new Error('gateway down')
      },
      claimed,
    )
    expect(result).toEqual([])
  })

  it('counts each endorser once per skill and sorts by count', async () => {
    const second = Keypair.random()
    const secondClaimed = async (address: string) => address === endorser || address === second.publicKey()
    const make = async (key: Keypair, skill: string) => {
      const signed = await sign(key, { ...fields, endorser: key.publicKey(), skill })
      return pin(signed)
    }
    const items = [
      await make(endorserKey, 'Rust'),
      await make(endorserKey, 'rust'),
      await make(second, 'Rust'),
      await make(second, 'Go'),
    ]
    const verified = []
    for (const item of items) {
      const result = await verifyEndorsement({ ...item, subject }, secondClaimed)
      if (result) verified.push(result)
    }
    const summary = summarizeEndorsements(verified)
    expect(summary[0]).toMatchObject({ skill: 'Rust', count: 2 })
    expect(summary[0].endorsers).toEqual([endorser, second.publicKey()])
    expect(summary[1]).toMatchObject({ skill: 'Go', count: 1 })
  })
})

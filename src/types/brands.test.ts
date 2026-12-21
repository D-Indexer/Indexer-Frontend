import { StrKey } from '@stellar/stellar-sdk'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { stellarService, type FolderWrite } from '@/services/stellar/stellarService'
import { ipfsService } from '@/services/ipfs/ipfsService'
import {
  parseAccountAddress,
  parseCid,
  parseContractId,
  parseFolderName,
  parseTxHash,
  type AccountAddress,
  type Cid,
  type ContractId,
  type FolderName,
  type TxHash,
} from './brands'

const ADDRESS = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1))
const CONTRACT = StrKey.encodeContract(Buffer.alloc(32, 2))
const CID_V0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'
const CID_V1 = 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymzrh4uppdb2ckvkq'
const TX_HASH = 'a'.repeat(64)

describe('smart constructors', () => {
  it('parseFolderName normalizes the .folder suffix and rejects invalid labels', () => {
    expect(parseFolderName('jane')).toEqual({ ok: true, value: 'jane.folder' })
    expect(parseFolderName('jane.folder')).toEqual({ ok: true, value: 'jane.folder' })
    expect(parseFolderName('Jane')).toEqual({ ok: false, error: 'Use only lowercase letters, digits and hyphens.' })
    expect(parseFolderName('ab').ok).toBe(false)
  })

  it('parseCid accepts contract CIDs only', () => {
    expect(parseCid(CID_V0)).toEqual({ ok: true, value: CID_V0 })
    expect(parseCid(CID_V1)).toEqual({ ok: true, value: CID_V1 })
    expect(parseCid(ADDRESS).ok).toBe(false)
    expect(parseCid('not-a-cid').ok).toBe(false)
  })

  it('parseAccountAddress accepts G-addresses only', () => {
    expect(parseAccountAddress(ADDRESS)).toEqual({ ok: true, value: ADDRESS })
    expect(parseAccountAddress(CONTRACT).ok).toBe(false)
    expect(parseAccountAddress(CID_V1).ok).toBe(false)
  })

  it('parseContractId accepts C-addresses only', () => {
    expect(parseContractId(CONTRACT)).toEqual({ ok: true, value: CONTRACT })
    expect(parseContractId(ADDRESS).ok).toBe(false)
  })

  it('parseTxHash accepts 64 hex characters only', () => {
    expect(parseTxHash(TX_HASH)).toEqual({ ok: true, value: TX_HASH })
    expect(parseTxHash('a'.repeat(63)).ok).toBe(false)
    expect(parseTxHash(`g${'a'.repeat(63)}`).ok).toBe(false)
  })
})

describe('brand types', () => {
  it('brands are still strings for reading', () => {
    expectTypeOf<FolderName>().toMatchTypeOf<string>()
    expectTypeOf<Cid>().toMatchTypeOf<string>()
    expectTypeOf<AccountAddress>().toMatchTypeOf<string>()
    expectTypeOf<ContractId>().toMatchTypeOf<string>()
    expectTypeOf<TxHash>().toMatchTypeOf<string>()
  })

  it('raw strings are rejected where a brand is required', () => {
    expectTypeOf<string>().not.toMatchTypeOf<Cid>()
    expectTypeOf<string>().not.toMatchTypeOf<AccountAddress>()
    expectTypeOf<string>().not.toMatchTypeOf<FolderName>()
    expectTypeOf<string>().not.toMatchTypeOf<ContractId>()
    expectTypeOf<string>().not.toMatchTypeOf<TxHash>()
  })

  it('brands are not interchangeable', () => {
    expectTypeOf<Cid>().not.toMatchTypeOf<AccountAddress>()
    expectTypeOf<AccountAddress>().not.toMatchTypeOf<Cid>()
  })

  it('stellarService and ipfsService require branded identifiers', () => {
    expectTypeOf(stellarService.verifyPortfolio).parameter(0).toEqualTypeOf<AccountAddress>()
    expectTypeOf(stellarService.getOnChainPortfolio).parameter(0).toEqualTypeOf<AccountAddress>()
    expectTypeOf(stellarService.invoke).parameter(0).toEqualTypeOf<AccountAddress>()
    expectTypeOf<Extract<FolderWrite, { method: 'claim_folder' }>['folderName']>().toEqualTypeOf<FolderName>()
    expectTypeOf<Extract<FolderWrite, { method: 'mint_portfolio' }>['ipfsCid']>().toEqualTypeOf<Cid>()
    expectTypeOf(ipfsService.gatewayUrl).parameter(0).toEqualTypeOf<Cid>()
    expectTypeOf(ipfsService.gatewayBrowseUrl).parameter(0).toEqualTypeOf<Cid>()
  })
})

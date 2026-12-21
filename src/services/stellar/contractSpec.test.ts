import { describe, expect, it } from 'vitest'
import { formatNative, isViewFunction, parseArgValue } from './contractSpec'

describe('isViewFunction', () => {
  it('lists read-only Folder functions by prefix', () => {
    expect(isViewFunction('get_portfolio')).toBe(true)
    expect(isViewFunction('verify_portfolio')).toBe(true)
    expect(isViewFunction('is_admin')).toBe(true)
  })

  it('excludes write functions', () => {
    expect(isViewFunction('claim_folder')).toBe(false)
    expect(isViewFunction('mint_portfolio')).toBe(false)
  })
})

describe('parseArgValue', () => {
  it('parses scalars to the native types the SDK expects', () => {
    expect(parseArgValue('U32', ' 7 ')).toBe(7)
    expect(parseArgValue('U128', '340282366920938463463374607431768211455')).toBe(
      340282366920938463463374607431768211455n,
    )
    expect(parseArgValue('Bool', 'true')).toBe(true)
    expect(parseArgValue('Address', 'GABC')).toBe('GABC')
  })

  it('decodes hex for bytes types', () => {
    expect(parseArgValue('BytesN', '0x0aff')).toEqual(Uint8Array.from([0x0a, 0xff]))
    expect(parseArgValue('Bytes', '')).toEqual(new Uint8Array())
  })

  it('rejects malformed input instead of encoding it', () => {
    expect(() => parseArgValue('Bool', 'yes')).toThrow('Expected true or false.')
    expect(() => parseArgValue('BytesN', 'zz')).toThrow('Expected hex bytes')
    expect(() => parseArgValue('U64', '1.5')).toThrow()
  })

  it('takes JSON for composite types', () => {
    expect(parseArgValue('Vec', '[1,2]')).toEqual([1, 2])
  })
})

describe('formatNative', () => {
  it('renders bigints as decimal strings', () => {
    expect(formatNative({ supply: 12n })).toBe('{\n  "supply": "12"\n}')
  })
})

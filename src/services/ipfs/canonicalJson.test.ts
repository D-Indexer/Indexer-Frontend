import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { canonicalizeJson } from './canonicalJson'

const FC_SEED = 383
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/

describe('canonicalizeJson (RFC 8785)', () => {
  it('is independent of key insertion order', () => {
    expect(canonicalizeJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalizeJson({ a: { c: 3, d: 2 }, b: 1 }))
    expect(canonicalizeJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}')
  })

  it('sorts keys by UTF-16 code units (RFC 8785 section 3.2.3)', () => {
    const input = { '\u20ac': 'Euro', '\r': 'CR', '\ufb33': 'Hebrew', '1': 'One', '\ud83d\ude00': 'Emoji', '\u0080': 'C1', 'ö': 'o' }
    expect(Object.keys(JSON.parse(canonicalizeJson(input)) as object)).toHaveLength(7)
    expect(canonicalizeJson(input)).toBe(
      '{"\\r":"CR","1":"One","\u0080":"C1","ö":"o","\u20ac":"Euro","\ud83d\ude00":"Emoji","\ufb33":"Hebrew"}',
    )
  })

  it('serialises numbers the ES way (RFC 8785 section 3.2.2.3 vectors)', () => {
    expect(canonicalizeJson([333333333.3333333, 1e30, 4.5, 0.002, 1e-27, -0])).toBe('[333333333.3333333,1e+30,4.5,0.002,1e-27,0]')
  })

  it('matches the RFC 8785 section 3.2.4 example (numbers and literals)', () => {
    const input = { numbers: [333333333.33333329, 1e30, 4.5, 0.002, 1e-27], string: 'A\n"', literals: [null, true, false] }
    expect(canonicalizeJson(input)).toBe(
      '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"A\\n\\""}',
    )
  })

  it('emits no insignificant whitespace and rejects non-finite numbers', () => {
    expect(canonicalizeJson({ a: [1, { b: null }] })).toBe('{"a":[1,{"b":null}]}')
    expect(() => canonicalizeJson(Number.NaN)).toThrow(TypeError)
  })
})

describe('canonicalizeJson properties (fast-check, #383)', () => {
  const jsonValue = fc.jsonValue()
  // Arbitrary UTF-16 code units, including lone surrogates.
  const anyString = fc.string({ unit: 'binary' })

  it('is idempotent: canonicalising the parsed output gives the same text', () => {
    fc.assert(
      fc.property(jsonValue, (value) => {
        const once = canonicalizeJson(value)
        expect(canonicalizeJson(JSON.parse(once))).toBe(once)
      }),
      { seed: FC_SEED },
    )
  })

  it('round-trips: parse(serialize(x)) equals x', () => {
    fc.assert(
      fc.property(jsonValue, (value) => {
        // JSON.stringify drops the sign of -0 too, so this is the value JCS is expected to preserve.
        expect(JSON.parse(canonicalizeJson(value))).toEqual(JSON.parse(JSON.stringify(value)))
      }),
      { seed: FC_SEED },
    )
  })

  it('is stable under key permutation', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.tuple(fc.string(), jsonValue), { selector: ([key]) => key, maxLength: 8 }), (entries) => {
        const forward = Object.fromEntries(entries)
        const backward = Object.fromEntries([...entries].reverse())
        expect(canonicalizeJson(backward)).toBe(canonicalizeJson(forward))
      }),
      { seed: FC_SEED },
    )
  })

  it('rejects any string or key containing a lone surrogate (RFC 8785 / I-JSON)', () => {
    fc.assert(
      fc.property(anyString, (text) => {
        if (LONE_SURROGATE_RE.test(text)) {
          expect(() => canonicalizeJson(text)).toThrow(TypeError)
          expect(() => canonicalizeJson({ [text]: 1 })).toThrow(TypeError)
        } else {
          expect(() => canonicalizeJson(text)).not.toThrow()
          expect(() => canonicalizeJson({ [text]: 1 })).not.toThrow()
        }
      }),
      { seed: FC_SEED },
    )
  })

  it('accepts valid surrogate pairs and rejects lone halves (regression)', () => {
    expect(canonicalizeJson('😀')).toBe('"😀"')
    expect(() => canonicalizeJson('\ud83d')).toThrow(TypeError)
    expect(() => canonicalizeJson('\ude00')).toThrow(TypeError)
    expect(() => canonicalizeJson({ '\ud800': 1 })).toThrow(TypeError)
  })

  it('serialises sparse array holes as null (regression: previously produced invalid JSON "[,1]")', () => {
    const sparse: unknown[] = []
    sparse[1] = 1
    expect(canonicalizeJson(sparse)).toBe('[null,1]')
  })
})

import { describe, expect, it } from 'vitest'
import { isValidSectionOrder, moveSectionKey, orderSectionEntries, orderSectionKeys } from './sectionOrder'

describe('orderSectionKeys', () => {
  it('uses the explicit order and keeps unlisted keys after it in their original order', () => {
    expect(orderSectionKeys(['a', 'b', 'c', 'd'], ['c', 'a'])).toEqual(['c', 'a', 'b', 'd'])
  })

  it('keeps the given keys order when no order is set', () => {
    expect(orderSectionKeys(['a', 'b'])).toEqual(['a', 'b'])
    expect(orderSectionKeys(['a', 'b'], [])).toEqual(['a', 'b'])
  })

  it('ignores listed keys that are not present and duplicate listings', () => {
    expect(orderSectionKeys(['a', 'b'], ['x', 'b', 'b', 'a'])).toEqual(['b', 'a'])
  })
})

describe('isValidSectionOrder', () => {
  it('accepts a permutation of a subset of known keys', () => {
    expect(isValidSectionOrder(['b', 'a'], ['a', 'b', 'c'])).toBe(true)
    expect(isValidSectionOrder([], ['a'])).toBe(true)
  })

  it('rejects unknown keys, duplicates, non-arrays and non-strings', () => {
    expect(isValidSectionOrder(['a', 'zzz'], ['a', 'b'])).toBe(false)
    expect(isValidSectionOrder(['a', 'a'], ['a', 'b'])).toBe(false)
    expect(isValidSectionOrder('a', ['a'])).toBe(false)
    expect(isValidSectionOrder([1], ['1'])).toBe(false)
    expect(isValidSectionOrder(null, ['a'])).toBe(false)
  })
})

describe('moveSectionKey', () => {
  it('swaps the item with its neighbour', () => {
    expect(moveSectionKey(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moveSectionKey(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
  })

  it('leaves the order unchanged for out-of-range moves and does not mutate the input', () => {
    const order = ['a', 'b']
    expect(moveSectionKey(order, 0, -1)).toEqual(['a', 'b'])
    expect(moveSectionKey(order, 1, 1)).toEqual(['a', 'b'])
    expect(order).toEqual(['a', 'b'])
  })
})

describe('orderSectionEntries', () => {
  it('returns sections in the owner order', () => {
    expect(orderSectionEntries({ projects: 'P', experience: 'E' }, ['experience', 'projects'])).toEqual([
      ['experience', 'E'],
      ['projects', 'P'],
    ])
  })
})

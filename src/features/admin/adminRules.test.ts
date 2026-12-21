import { describe, expect, it } from 'vitest'
import { getAddAdminBlockReason, getRemoveAdminBlockReason, templateCapacityPercent } from './adminRules'

const A = 'GAAAA-admin-a'
const B = 'GBBBB-admin-b'

describe('getRemoveAdminBlockReason', () => {
  it('blocks removing the last admin with the catalogued message', () => {
    expect(getRemoveAdminBlockReason([A], A)).toBe('The last admin cannot be removed.')
  })

  it('allows removing one of several admins', () => {
    expect(getRemoveAdminBlockReason([A, B], B)).toBeNull()
  })

  it('blocks an address that is not an admin', () => {
    expect(getRemoveAdminBlockReason([A, B], 'GCCCC')).toBe('That address is not an admin.')
  })
})

describe('getAddAdminBlockReason', () => {
  it('blocks adding an address that is already an admin', () => {
    expect(getAddAdminBlockReason([A], A)).toBe('That address is already an admin.')
  })

  it('allows adding a new address', () => {
    expect(getAddAdminBlockReason([A], B)).toBeNull()
  })
})

describe('templateCapacityPercent', () => {
  it('rounds the fill level', () => {
    expect(templateCapacityPercent(1, 3)).toBe(33)
  })

  it('clamps to 0–100 and handles an unknown limit', () => {
    expect(templateCapacityPercent(5, 3)).toBe(100)
    expect(templateCapacityPercent(0, 0)).toBe(0)
  })
})

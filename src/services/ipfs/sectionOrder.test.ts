import { describe, expect, it } from 'vitest'
import type { PortfolioContent } from '@/types'
import { orderSectionEntries } from '@/utils/sectionOrder'
import { canonicalizeJson } from './canonicalJson'
import { isPortfolioContent } from './ipfsService'

const base = (overrides: Partial<PortfolioContent> = {}): PortfolioContent => ({
  schema_version: 1,
  folder: 'alice',
  template_id: 1,
  name: 'Alice',
  headline: '',
  bio: 'Bio',
  skills: [],
  links: [],
  sections: { projects: 'P', experience: 'E', certifications: 'C' },
  updated_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

describe('section_order in portfolio documents', () => {
  it('accepts documents without section_order (template default)', () => {
    expect(isPortfolioContent(base())).toBe(true)
  })

  it('accepts a valid section_order', () => {
    expect(isPortfolioContent(base({ section_order: ['experience', 'projects'] }))).toBe(true)
  })

  it('rejects section_order entries that are not section keys, duplicated, or not an array', () => {
    expect(isPortfolioContent({ ...base(), section_order: ['unknown'] })).toBe(false)
    expect(isPortfolioContent({ ...base(), section_order: ['projects', 'projects'] })).toBe(false)
    expect(isPortfolioContent({ ...base(), section_order: 'projects' })).toBe(false)
  })

  it('keeps the owner order through canonicalisation, which sorts object keys', () => {
    const content = base({ section_order: ['experience', 'projects', 'certifications'] })
    const roundTripped = JSON.parse(canonicalizeJson(content)) as PortfolioContent
    // The sections map is re-keyed alphabetically by canonicalisation...
    expect(Object.keys(roundTripped.sections)).toEqual(['certifications', 'experience', 'projects'])
    // ...but the array, and therefore the effective order, is unchanged.
    expect(orderSectionEntries(roundTripped.sections, roundTripped.section_order).map(([key]) => key)).toEqual([
      'experience',
      'projects',
      'certifications',
    ])
  })
})

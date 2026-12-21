import { describe, expect, it } from 'vitest'
import { mergePrivateSections } from './usePrivateSections'
import type { PortfolioContent } from '@/types'

describe('mergePrivateSections', () => {
  const content: PortfolioContent = {
    schema_version: 1,
    folder: 'jane',
    template_id: 1,
    name: 'Jane',
    headline: '',
    bio: '',
    skills: [],
    links: [],
    sections: {},
    updated_at: '2026-01-01T00:00:00.000Z',
  }
  const withPrivate = { ...content, sections: { projects: 'Public work' } }

  it('adds unlocked private sections alongside public ones', () => {
    const merged = mergePrivateSections(withPrivate, { status: 'unlocked', sections: { phone: '+1 555 0100' } })
    expect(merged.sections).toEqual({ projects: 'Public work', phone: '+1 555 0100' })
  })

  it('leaves content untouched when private sections are locked, failed or absent', () => {
    expect(mergePrivateSections(withPrivate, { status: 'locked' })).toBe(withPrivate)
    expect(mergePrivateSections(withPrivate, { status: 'pending' })).toBe(withPrivate)
    expect(mergePrivateSections(withPrivate, { status: 'failed', message: 'nope' })).toBe(withPrivate)
    expect(mergePrivateSections(withPrivate, { status: 'none' })).toBe(withPrivate)
  })
})

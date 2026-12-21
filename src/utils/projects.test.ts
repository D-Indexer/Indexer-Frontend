import { describe, expect, it } from 'vitest'
import type { Project } from '@/types'
import {
  MAX_PROJECT_TECH,
  MAX_PROJECT_TITLE_LENGTH,
  MAX_PROJECTS,
  projectListError,
  validateProject,
} from './projects'

const today = new Date('2026-12-21T00:00:00Z')

const project = (overrides: Partial<Project> = {}): Project => ({
  title: 'Folder frontend',
  summary: 'Claim a name and mint a portfolio.',
  tech: ['React', 'Soroban'],
  links: [{ kind: 'github', url: 'https://github.com/D-Indexer/frontend', label: 'Source' }],
  ...overrides,
})

describe('validateProject', () => {
  it('accepts a complete project', () => {
    expect(validateProject(project({ role: 'Lead', period: { start: '2025-01', end: '2025-06' } }), today)).toEqual({})
  })

  it('requires a title and limits its length', () => {
    expect(validateProject(project({ title: '' }), today)).toEqual({ title: 'Enter the project title.' })
    expect(validateProject(project({ title: 'x'.repeat(MAX_PROJECT_TITLE_LENGTH + 1) }), today)).toHaveProperty('title')
  })

  it('reports an end date before the start date on the period field', () => {
    expect(validateProject(project({ period: { start: '2026-02', end: '2026-01' } }), today)).toEqual({
      period: 'End date cannot be before the start date.',
    })
  })

  it('rejects unsafe links and too many technologies', () => {
    expect(validateProject(project({ links: [{ kind: 'website', url: 'javascript:alert(1)', label: 'Bad' }] }), today)).toEqual({
      links: 'Enter a valid http(s) URL.',
    })
    const tooMany = Array.from({ length: MAX_PROJECT_TECH + 1 }, (_, index) => `tech${index}`)
    expect(validateProject(project({ tech: tooMany }), today)).toHaveProperty('tech')
  })
})

describe('projectListError', () => {
  it('limits the number of projects', () => {
    expect(projectListError(Array.from({ length: MAX_PROJECTS }, () => project()))).toBeUndefined()
    expect(projectListError(Array.from({ length: MAX_PROJECTS + 1 }, () => project()))).toBe(`Keep to at most ${MAX_PROJECTS} projects.`)
  })
})

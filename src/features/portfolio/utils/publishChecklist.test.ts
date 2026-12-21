import { describe, expect, it } from 'vitest'
import type { PortfolioContent, TemplateMetadata } from '@/types'
import { buildPublishChecklist, getMissingTemplateFields, hasPublishWarnings, BIO_GUIDANCE_MIN_LENGTH } from './publishChecklist'

const metadata: TemplateMetadata = {
  schema_version: 1,
  template_id: 1,
  name: 'Developer',
  description: '',
  target_industry: '',
  fields: ['bio', 'github', 'skills', 'projects'],
}

const longBio = 'Builds reliable software for teams that ship every week. '.repeat(2)

const content = (overrides: Partial<PortfolioContent> = {}): PortfolioContent => ({
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane',
  headline: 'Engineer',
  bio: longBio,
  skills: ['Rust'],
  links: [],
  sections: { github: 'https://github.com/jane', projects: 'Things' },
  updated_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

const ids = (items: ReturnType<typeof buildPublishChecklist>) => items.map((item) => item.id)

describe('buildPublishChecklist', () => {
  it('reports no items for a complete, well-formed portfolio with checked links', () => {
    const items = buildPublishChecklist({
      content: content({ links: ['https://example.com'] }),
      metadata,
      reachability: { 'https://example.com': true },
    })
    expect(items).toEqual([])
    expect(hasPublishWarnings(items)).toBe(false)
  })

  it('lists template fields left empty, based on metadata.fields', () => {
    const items = buildPublishChecklist({ content: content({ skills: [], sections: {} }), metadata })
    expect(items).toContainEqual(expect.objectContaining({ id: 'template-fields', severity: 'warning' }))
    expect(items.find((item) => item.id === 'template-fields')?.message).toContain('Github, Skills, Projects')
  })

  it('skips template coverage when metadata could not be resolved', () => {
    const items = buildPublishChecklist({ content: content({ skills: [], sections: {} }), metadata: null })
    expect(ids(items)).not.toContain('template-fields')
  })

  it('checks each field type against its content location', () => {
    expect(getMissingTemplateFields(content({ bio: '  ' }), ['bio'])).toEqual(['bio'])
    expect(getMissingTemplateFields(content({ skills: [] }), ['skills'])).toEqual(['skills'])
    expect(getMissingTemplateFields(content({ sections: { projects: ' ' } }), ['projects'])).toEqual(['projects'])
    expect(getMissingTemplateFields(content(), ['bio', 'skills', 'github', 'projects'])).toEqual([])
  })

  it('gives bio length guidance without blocking', () => {
    const items = buildPublishChecklist({ content: content({ bio: 'Short bio.' }), metadata: null })
    expect(items).toContainEqual(expect.objectContaining({ id: 'bio-short', severity: 'warning' }))
    expect(items[0].message).toContain(`${BIO_GUIDANCE_MIN_LENGTH}+`)
  })

  it('flags an overly long headline and bio', () => {
    const items = buildPublishChecklist({
      content: content({ headline: 'x'.repeat(121), bio: 'y'.repeat(1201) }),
      metadata: null,
    })
    expect(ids(items)).toEqual(expect.arrayContaining(['headline-long', 'bio-long']))
  })

  it('flags duplicate links, ignoring case and trailing slashes', () => {
    const items = buildPublishChecklist({
      content: content({ links: ['https://example.com/', 'HTTPS://example.com', 'https://other.dev'] }),
      metadata: null,
      reachability: {},
    })
    expect(items.find((item) => item.id === 'links-duplicate')?.message).toContain('HTTPS://example.com')
  })

  it('suggests https for http links', () => {
    const items = buildPublishChecklist({ content: content({ links: ['http://example.com'] }), metadata: null, reachability: {} })
    expect(items).toContainEqual(expect.objectContaining({ id: 'links-http', severity: 'warning' }))
  })

  it('explains that reachability was skipped when no backend check is available', () => {
    const items = buildPublishChecklist({ content: content({ links: ['https://example.com'] }), metadata: null })
    expect(items).toContainEqual(expect.objectContaining({ id: 'links-unchecked', severity: 'info' }))
    expect(hasPublishWarnings(items)).toBe(false)
  })

  it('flags unreachable links when a backend check reports them', () => {
    const items = buildPublishChecklist({
      content: content({ links: ['https://ok.dev', 'https://gone.dev'] }),
      metadata: null,
      reachability: { 'https://ok.dev': true, 'https://gone.dev': false },
    })
    expect(items.find((item) => item.id === 'links-unreachable')?.message).toBe('Could not reach: https://gone.dev.')
  })

  it('does not report link checks when there are no links', () => {
    const items = buildPublishChecklist({ content: content({ links: [] }), metadata: null })
    expect(ids(items)).not.toContain('links-unchecked')
  })
})

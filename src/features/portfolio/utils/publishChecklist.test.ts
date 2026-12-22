import { describe, expect, it } from 'vitest'
import type { PortfolioContent, TemplateMetadata } from '@/types'
import { BIO_MAX_CHARS, HEADLINE_MAX_CHARS, runPublishChecklist } from './publishChecklist'

const metadata: TemplateMetadata = {
  schema_version: 1,
  template_id: 1,
  name: 'Developer',
  description: '',
  target_industry: '',
  fields: ['bio', 'github', 'skills', 'projects'],
}

const content = (overrides: Partial<PortfolioContent> = {}): PortfolioContent => ({
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane Doe',
  headline: 'Product engineer',
  bio: 'I build useful things for people across the web and mobile platforms.',
  skills: ['Rust'],
  links: ['https://github.com/janedoe'],
  sections: { github: 'janedoe', projects: 'Folder' },
  updated_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

const ids = (items: { id: string }[]) => items.map((item) => item.id)

describe('runPublishChecklist', () => {
  it('reports nothing for a complete portfolio beyond the reachability note', () => {
    const result = runPublishChecklist(content(), metadata)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
    expect(ids(result.info)).toEqual(['link-reachability-skipped'])
  })

  it('flags template fields that are empty, mapping core fields to their inputs', () => {
    const result = runPublishChecklist(content({ bio: '', skills: [], sections: {} }), metadata)
    expect(ids(result.warnings)).toEqual(['template-field-bio', 'template-field-github', 'template-field-skills', 'template-field-projects'])
    expect(result.warnings[1].message).toContain('“Github”')
  })

  it('says template coverage was skipped when metadata is unavailable', () => {
    const result = runPublishChecklist(content({ sections: {} }), null)
    expect(ids(result.info)).toContain('template-metadata-unavailable')
    expect(result.warnings.some((item) => item.id.startsWith('template-field-'))).toBe(false)
  })

  it('warns on an overlong headline and a too-long bio', () => {
    const result = runPublishChecklist(
      content({ headline: 'h'.repeat(HEADLINE_MAX_CHARS + 1), bio: 'b'.repeat(BIO_MAX_CHARS + 1) }),
      metadata,
    )
    expect(ids(result.warnings)).toEqual(['headline-long', 'bio-long'])
  })

  it('warns on a short bio', () => {
    const result = runPublishChecklist(content({ bio: 'Short bio.' }), metadata)
    expect(ids(result.warnings)).toEqual(['bio-short'])
  })

  it('flags duplicate links once, ignoring case and trailing slashes', () => {
    const result = runPublishChecklist(
      content({ links: ['https://example.com/me', 'https://EXAMPLE.com/me/', 'https://example.com/me'] }),
      metadata,
    )
    expect(ids(result.warnings)).toEqual(['link-duplicate-1'])
  })

  it('suggests https for http links', () => {
    const result = runPublishChecklist(content({ links: ['http://example.com'] }), metadata)
    expect(ids(result.warnings)).toEqual(['link-http-0'])
  })

  it('treats an invalid template id as a blocking error', () => {
    const result = runPublishChecklist(content({ template_id: 0 }), metadata)
    expect(ids(result.errors)).toEqual(['schema-template-id'])
  })

  it('does not mention reachability when there are no links', () => {
    const result = runPublishChecklist(content({ links: [] }), metadata)
    expect(result.info).toEqual([])
  })
})

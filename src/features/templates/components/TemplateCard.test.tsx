import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TemplateMetadataStatus, TemplateWithMetadata } from '@/types'
import { TemplateCard } from './TemplateCard'

const createTemplate = (status: TemplateMetadataStatus): TemplateWithMetadata => ({
  id: 1,
  metadataUri: 'ipfs://bafkreiabc',
  creator: null,
  registeredAt: '2026-11-09T00:00:00.000Z',
  metadataStatus: status,
  metadata:
    status === 'missing' || status === 'error' || status === 'mismatch'
      ? null
      : {
          schema_version: 1,
          template_id: 1,
          name: 'Developer',
          description: 'Dev template',
          target_industry: 'Tech',
          fields: ['bio'],
        },
})

describe('TemplateCard preview thumbnail', () => {
  it('renders AVIF and WebP sources with a lazy, sized, labelled image', () => {
    const { container } = render(<TemplateCard template={createTemplate('verified')} />)
    const img = screen.getByRole('img', { name: 'Preview of the Developer template' })
    expect(img).toHaveAttribute('src', '/template-previews/template-1-480.webp')
    expect(img).toHaveAttribute('width', '480')
    expect(img).toHaveAttribute('height', '360')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('decoding', 'async')

    const sources = Array.from(container.querySelectorAll('picture > source'))
    expect(sources.map((source) => source.getAttribute('type'))).toEqual(['image/avif', 'image/webp'])
    expect(sources[0]).toHaveAttribute('srcset', '/template-previews/template-1-480.avif 480w, /template-previews/template-1-960.avif 960w')
  })

  it('keeps the reserved box and drops the image when the thumbnail fails to load', () => {
    const { container } = render(<TemplateCard template={createTemplate('verified')} />)
    fireEvent.error(screen.getByRole('img', { name: /Preview of the Developer template/ }))
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(container.querySelector('.template-card__preview')).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('Developer')
  })
})

describe('TemplateCard Metadata Integrity Status', () => {
  it('renders verified badge for verified templates', () => {
    render(<TemplateCard template={createTemplate('verified')} />)
    expect(screen.getByText('Verified')).toBeInTheDocument()
  })

  it('renders unverified badge for unverified templates', () => {
    render(<TemplateCard template={createTemplate('unverified')} />)
    expect(screen.getByText('Unverified')).toBeInTheDocument()
  })

  it('renders missing badge for missing metadata', () => {
    render(<TemplateCard template={createTemplate('missing')} />)
    expect(screen.getByText('Missing')).toBeInTheDocument()
  })

  it('renders gateway error badge for error status', () => {
    render(<TemplateCard template={createTemplate('error')} />)
    expect(screen.getByText('Gateway error')).toBeInTheDocument()
  })

  it('renders mismatch badge and disables selection button for tampered templates', () => {
    render(
      <TemplateCard
        template={createTemplate('mismatch')}
        action={<button type="button">Select Template</button>}
      />,
    )
    expect(screen.getByText('Hash mismatch')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Select Template' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tampered/ })).toBeDisabled()
  })
})

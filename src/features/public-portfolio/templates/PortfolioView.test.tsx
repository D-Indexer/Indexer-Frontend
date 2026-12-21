import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PortfolioContent, Project } from '@/types'
import { PortfolioView } from './PortfolioView'

const content: PortfolioContent = {
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane Doe',
  headline: 'Engineer',
  bio: 'I build things.',
  skills: [],
  links: [],
  sections: {},
  experience: [
    { company: 'Acme', title: 'Engineer', startDate: '2015', endDate: '2018-05' },
    { company: 'Hooli', title: 'CTO', startDate: '2019-03' },
  ],
  education: [{ institution: 'University of Oklahoma', studyType: 'Bachelor', startDate: '2011', endDate: '2014-05' }],
  updated_at: '',
}

describe('PortfolioView timeline', () => {
  it('renders experience and education as ordered lists with machine-readable dates', () => {
    const { container } = render(<PortfolioView content={content} templateId={1} />)

    const timelines = container.querySelectorAll('ol.portfolio__timeline')
    expect(timelines).toHaveLength(2)

    const [experience, education] = Array.from(timelines)
    expect(within(experience as HTMLElement).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['CTO', 'Engineer'])
    expect(within(education as HTMLElement).getByRole('heading', { level: 3 })).toHaveTextContent('University of Oklahoma')

    expect(container.querySelector('time[datetime="2019-03"]')).not.toBeNull()
    expect(container.querySelector('time[datetime="2015"]')).not.toBeNull()
    expect(container.querySelector('time[datetime="2018-05"]')).not.toBeNull()
  })

  it('marks a current role as present and shows the duration of a closed one', () => {
    render(<PortfolioView content={content} templateId={1} />)

    expect(screen.getByText(/Present/)).toBeInTheDocument()
    expect(screen.getByText(/3 yrs 5 mos/)).toBeInTheDocument()
  })

  it('falls back to the generic layout for an unknown template', () => {
    const { container } = render(<PortfolioView content={content} templateId={99} />)

    expect(container.querySelector('ol.portfolio__timeline')).toBeNull()
    expect(container.querySelector('.portfolio--generic')).not.toBeNull()
  })
})

describe('PortfolioView projects', () => {
  const project: Project = {
    title: 'Folder frontend',
    role: 'Lead',
    period: { start: '2025-01', end: '2025-06' },
    summary: 'Claim a name and mint a portfolio.',
    tech: ['React'],
    links: [
      { kind: 'github', url: 'https://github.com/D-Indexer', label: 'Source' },
      { kind: 'website', url: 'javascript:alert(1)', label: 'Unsafe' },
    ],
  }
  const withProjects: PortfolioContent = { ...content, projects: [project], sections: { projects: 'Legacy text' } }

  it('renders structured projects as cards and hides the legacy projects text', () => {
    const { container } = render(<PortfolioView content={withProjects} templateId={1} />)

    const section = screen.getByRole('region', { name: 'Projects' })
    expect(within(section).getByRole('heading', { level: 3 })).toHaveTextContent('Folder frontend')
    expect(container.querySelectorAll('li.portfolio__card')).toHaveLength(1)
    expect(container.querySelector('time[datetime="2025-06"]')).not.toBeNull()
    expect(within(section).getByRole('link')).toHaveAttribute('href', 'https://github.com/D-Indexer')
    expect(screen.queryByText('Legacy text')).toBeNull()
  })

  it('keeps rendering legacy sections.projects when there are no structured projects', () => {
    render(<PortfolioView content={{ ...content, sections: { projects: 'Legacy text' } }} templateId={1} />)

    expect(screen.getByText('Legacy text')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Projects' })).toBeNull()
  })

  it('renders projects as a list on the generic layout', () => {
    const { container } = render(<PortfolioView content={withProjects} templateId={99} />)

    expect(container.querySelector('ul.portfolio__list strong')).toHaveTextContent('Folder frontend')
    expect(screen.queryByText('Legacy text')).toBeNull()
  })
})

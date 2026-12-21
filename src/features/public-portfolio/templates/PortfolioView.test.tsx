import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PortfolioContent } from '@/types'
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

import { Component, type ComponentType, type ErrorInfo, type ReactNode } from 'react'
import { ExternalLink } from '@/components/ui'
import { Markdown } from '@/components/ui/Markdown'
import type { PortfolioContent, Position, Project, Study } from '@/types'
import { formatDuration, formatPartialDate, humanizeField, sanitizeDisplayText } from '@/utils/format'
import { isHttpUrl } from '@/utils/validation'
import { durationInMonths, parsePartialDate, sortTimeline } from '@/utils/timeline'
import { GenericLayout } from './layouts/GenericLayout'
import { sectionsWithoutLegacyProjects } from './sections'

interface ViewProps {
  content: PortfolioContent
}

export interface PortfolioViewProps {
  content: PortfolioContent
  templateId: number | null
}

/** IPFS-sourced text, isolated from surrounding bidi context and stripped of invisible characters. */
const Text = ({ value }: { value: string }) => <bdi>{sanitizeDisplayText(value)}</bdi>

const Links = ({ links }: { links: string[] }) =>
  links.length > 0 ? (
    <ul className="portfolio__links" aria-label="Links">
      {links.map((link) => (
        <li key={link}>
          <ExternalLink href={link}>{sanitizeDisplayText(link.replace(/^https?:\/\//, ''))}</ExternalLink>
        </li>
      ))}
    </ul>
  ) : null

const Skills = ({ label = 'Skills', skills }: { label?: string; skills: string[] }) =>
  skills.length > 0 ? (
    <section className="portfolio__section" aria-label={label}>
      <h2>{label}</h2>
      <ul className="tag-list">
        {skills.map((skill) => (
          <li key={skill}>
            <Text value={skill} />
          </li>
        ))}
      </ul>
    </section>
  ) : null

/** Long-form text: Markdown for new documents, the plain-text paragraph for older ones. */
const Prose = ({ className = '', content, text }: { className?: string; content: Pick<PortfolioContent, 'content_format'>; text: string }) =>
  content.content_format === 'markdown' ? (
    <Markdown className={`portfolio__prose ${className}`.trim()} source={sanitizeDisplayText(text)} />
  ) : (
    <p className={`portfolio__prose ${className}`.trim()}>
      <Text value={text} />
    </p>
  )

const Sections = ({ sections, only }: { only?: string[]; sections: Record<string, string> }) => (
  <>
    {Object.entries(sections)
      .filter(([key, value]) => value && (!only || only.includes(key)))
      .map(([key, value]) => (
        <section key={key} className="portfolio__section">
          <h2>{humanizeField(key)}</h2>
          <p className="portfolio__prose">
            <Text value={value} />
          </p>
        </section>
      ))}
  </>
)

const Header = ({ content }: ViewProps) => (
  <header className="portfolio__header">
    <h1>
      <Text value={content.name} />
    </h1>
    {content.headline ? (
      <p className="portfolio__headline">
        <Text value={content.headline} />
      </p>
    ) : null}
    <p className="muted mono">
      <Text value={content.folder} />
    </p>
  </header>
)

/** A `<time>` with a machine-readable `datetime`; unparseable IPFS input renders as plain text. */
const DateTime = ({ value }: { value: string }) =>
  parsePartialDate(value) ? (
    <time dateTime={value}>{formatPartialDate(value)}</time>
  ) : (
    <Text value={value} />
  )

interface TimelineItem {
  heading: string
  subheading?: string | undefined
  startDate: string
  endDate?: string | undefined
  summary?: string | undefined
}

/** Reverse-chronological `<ol>` of dated entries (work history or education). */
const Timeline = ({ items, label }: { items: TimelineItem[]; label: string }) => {
  if (items.length === 0) return null
  return (
    <section className="portfolio__section" aria-label={label}>
      <h2>{label}</h2>
      <ol className="portfolio__timeline">
        {sortTimeline(items).map((item, index) => {
          const months = durationInMonths(item)
          return (
            <li key={index}>
              <h3>
                <Text value={item.heading} />
              </h3>
              {item.subheading ? (
                <p className="muted">
                  <Text value={item.subheading} />
                </p>
              ) : null}
              <p className="muted">
                <DateTime value={item.startDate} /> – {item.endDate === undefined ? 'Present' : <DateTime value={item.endDate} />}
                {months !== null ? ` · ${formatDuration(months)}` : null}
              </p>
              {item.summary ? (
                <p className="portfolio__prose">
                  <Text value={item.summary} />
                </p>
              ) : null}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const Experience = ({ positions = [] }: { positions?: Position[] }) => (
  <Timeline
    label="Experience"
    items={positions.map((position) => ({
      heading: position.title,
      subheading: position.company,
      startDate: position.startDate,
      endDate: position.endDate,
      summary: position.summary,
    }))}
  />
)

const Education = ({ studies = [] }: { studies?: Study[] }) => (
  <Timeline
    label="Education"
    items={studies.map((study) => ({
      heading: study.institution,
      subheading: [study.studyType, study.area].filter(Boolean).join(', ') || undefined,
      startDate: study.startDate,
      endDate: study.endDate,
    }))}
  />
)

/** Structured project cards (or a plain list). Entries without a usable title or summary are skipped. */
const Projects = ({ layout, projects }: { layout: 'cards' | 'list'; projects: Project[] | undefined }) => {
  const items = Array.isArray(projects) ? projects : []
  if (items.length === 0) return null
  return (
    <section className="portfolio__section" aria-label="Projects">
      <h2>Projects</h2>
      <ul className={layout === 'cards' ? 'portfolio__cards' : 'portfolio__list'}>
        {items.map((project, index) => (
          <li key={index} className="portfolio__card">
            <h3>
              <Text value={project.title} />
            </h3>
            {project.role ? (
              <p className="muted">
                <Text value={project.role} />
              </p>
            ) : null}
            {project.period ? (
              <p className="muted">
                <DateTime value={project.period.start} /> –{' '}
                {project.period.end === undefined ? 'Present' : <DateTime value={project.period.end} />}
              </p>
            ) : null}
            <p className="portfolio__prose">
              <Text value={project.summary} />
            </p>
            {project.tech.length > 0 ? (
              <ul className="tag-list" aria-label="Technologies">
                {project.tech.map((tech) => (
                  <li key={tech}>
                    <Text value={tech} />
                  </li>
                ))}
              </ul>
            ) : null}
            {project.links.some((link) => isHttpUrl(link.url)) ? (
              <ul className="portfolio__links" aria-label="Project links">
                {project.links
                  .filter((link) => isHttpUrl(link.url))
                  .map((link) => (
                    <li key={link.url}>
                      <ExternalLink href={link.url}>
                        <Text value={link.label || link.url} />
                      </ExternalLink>
                    </li>
                  ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Template 1, Developer: single page, skills first, then projects and history. */
const DeveloperView = ({ content }: ViewProps) => (
  <article className="portfolio portfolio--developer">
    <Header content={content} />
    <Prose content={content} text={content.bio} />
    <Skills skills={content.skills} />
    <Sections sections={sectionsWithoutLegacyProjects(content)} />
    <Projects layout="cards" projects={content.projects} />
    <Experience positions={content.experience} />
    <Education studies={content.education} />
    <Links links={content.links} />
  </article>
)

/** Template 2, Designer: visual-first, sections as a card grid. */
const DesignerView = ({ content }: ViewProps) => (
  <article className="portfolio portfolio--designer">
    <Header content={content} />
    <Prose className="portfolio__lead" content={content} text={content.bio} />
    <div className="portfolio__grid">
      <Sections sections={sectionsWithoutLegacyProjects(content)} />
    </div>
    <Projects layout="cards" projects={content.projects} />
    <Experience positions={content.experience} />
    <Education studies={content.education} />
    <Skills label="Tools and skills" skills={content.skills} />
    <Links links={content.links} />
  </article>
)

/** Template 3, Operations: résumé with a sidebar. */
const OperationsView = ({ content }: ViewProps) => (
  <article className="portfolio portfolio--operations">
    <Header content={content} />
    <div className="portfolio__resume">
      <div>
        <Prose content={content} text={content.bio} />
        <Sections sections={content.sections} only={['experience', 'references']} />
        <Projects layout="list" projects={content.projects} />
        <Experience positions={content.experience} />
        <Education studies={content.education} />
      </div>
      <div>
        <Skills skills={content.skills} />
        <Sections sections={content.sections} only={['certifications']} />
        <Links links={content.links} />
      </div>
    </div>
  </article>
)

const VIEWS: Record<number, ComponentType<ViewProps>> = {
  1: DeveloperView,
  2: DesignerView,
  3: OperationsView,
}

interface TemplateErrorBoundaryProps {
  children: ReactNode
  fallbackContent: PortfolioContent
}

interface TemplateErrorBoundaryState {
  hasError: boolean
}

/** Falls back to the generic layout when a template view throws, so one bad document never blanks the page. */
class TemplateErrorBoundary extends Component<TemplateErrorBoundaryProps, TemplateErrorBoundaryState> {
  override state: TemplateErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): TemplateErrorBoundaryState {
    return { hasError: true }
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('TemplateRenderer error, falling back to GenericLayout:', error, errorInfo)
  }

  override render() {
    if (this.state.hasError) {
      return <GenericLayout content={this.props.fallbackContent} />
    }
    return this.props.children
  }
}

/** Renders portfolio content with the view for its template, falling back to the generic layout. */
export const PortfolioView = ({ content, templateId }: PortfolioViewProps) => {
  const View: ComponentType<ViewProps> = (templateId !== null && VIEWS[templateId]) || GenericLayout
  return (
    <TemplateErrorBoundary fallbackContent={content}>
      <View content={content} />
    </TemplateErrorBoundary>
  )
}

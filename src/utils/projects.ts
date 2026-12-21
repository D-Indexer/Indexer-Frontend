import type { PortfolioLink, Project } from '@/types'
import { getPortfolioLinkError } from './portfolioLinks'
import { validateDateRange } from './timeline'
import { parseDelimitedList } from './validation'

export const MAX_PROJECTS = 20
export const MAX_PROJECT_TITLE_LENGTH = 120
export const MAX_PROJECT_ROLE_LENGTH = 120
export const MAX_PROJECT_SUMMARY_LENGTH = 1000
export const MAX_PROJECT_TECH = 20
export const MAX_PROJECT_TECH_LENGTH = 50

export type ProjectField = 'title' | 'role' | 'period' | 'summary' | 'tech' | 'links'
export type ProjectErrors = Partial<Record<ProjectField, string>>

/**
 * Editable form state for one project. Dates and tech stay as text while typing (tech is comma-separated,
 * like skills), and `draftToProject` converts them into the stored shape.
 */
export interface ProjectDraft {
  title: string
  role: string
  start: string
  end: string
  summary: string
  tech: string
  links: PortfolioLink[]
}

export const emptyProjectDraft = (): ProjectDraft => ({
  title: '',
  role: '',
  start: '',
  end: '',
  summary: '',
  tech: '',
  links: [],
})

export const projectToDraft = (project: Project): ProjectDraft => ({
  title: project.title,
  role: project.role ?? '',
  start: project.period?.start ?? '',
  end: project.period?.end ?? '',
  summary: project.summary,
  tech: project.tech.join(', '),
  links: project.links,
})

/** Empty optional fields are omitted from the stored project, so the canonical JSON stays minimal. */
export const draftToProject = (draft: ProjectDraft): Project => {
  const role = draft.role.trim()
  const start = draft.start.trim()
  const end = draft.end.trim()
  return {
    title: draft.title.trim(),
    ...(role ? { role } : {}),
    ...(start || end ? { period: { start, ...(end ? { end } : {}) } } : {}),
    summary: draft.summary.trim(),
    tech: parseDelimitedList(draft.tech),
    links: draft.links,
  }
}

/**
 * Legacy `sections.projects` text becomes one project entry: the first line is the title and the whole
 * text is the summary. Used only when the author asks for it; published documents are never rewritten.
 */
export const legacyProjectFromText = (text: string): Project => {
  const trimmed = text.trim()
  const firstLine = trimmed.split('\n')[0]?.trim() ?? ''
  return {
    title: firstLine.slice(0, MAX_PROJECT_TITLE_LENGTH),
    summary: trimmed,
    tech: [],
    links: [],
  }
}

/** Field-level errors for one project. Only the first problem per field is reported. */
export const validateProject = (project: Project, today: Date = new Date()): ProjectErrors => {
  const errors: ProjectErrors = {}
  if (!project.title) errors.title = 'Enter the project title.'
  else if (project.title.length > MAX_PROJECT_TITLE_LENGTH) errors.title = `Keep the title to ${MAX_PROJECT_TITLE_LENGTH} characters.`

  if (project.role && project.role.length > MAX_PROJECT_ROLE_LENGTH) errors.role = `Keep the role to ${MAX_PROJECT_ROLE_LENGTH} characters.`

  if (project.period) {
    const [issue] = validateDateRange({ startDate: project.period.start, endDate: project.period.end }, today)
    if (!project.period.start) errors.period = 'Enter a start date.'
    else if (issue) errors.period = issue.message
  }

  if (project.summary.length > MAX_PROJECT_SUMMARY_LENGTH) errors.summary = `Keep the summary to ${MAX_PROJECT_SUMMARY_LENGTH} characters.`

  if (project.tech.length > MAX_PROJECT_TECH || project.tech.some((item) => item.length > MAX_PROJECT_TECH_LENGTH)) {
    errors.tech = `Use at most ${MAX_PROJECT_TECH} technologies, each up to ${MAX_PROJECT_TECH_LENGTH} characters.`
  }

  const linkError = project.links.map(getPortfolioLinkError).find(Boolean)
  if (linkError) errors.links = linkError

  return errors
}

/** Error for the whole list, independent of the individual projects. */
export const projectListError = (projects: Project[]): string | undefined =>
  projects.length > MAX_PROJECTS ? `Keep to at most ${MAX_PROJECTS} projects.` : undefined

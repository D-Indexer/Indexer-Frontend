import type { Position, Project, Study, TemplateWithMetadata } from '@/types'
import { inferPortfolioLinkKind } from '@/utils/portfolioLinks'

export interface JsonResumeMappedValues {
  name: string
  headline: string
  bio: string
  skills: string
  links: string
  /** Structured projects from JSON Resume `projects`; empty unless the template has a `projects` field. */
  projects: Project[]
  sections: Record<string, string>
}

interface JsonResumeBasics {
  name?: unknown
  label?: unknown
  summary?: unknown
  url?: unknown
  profiles?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter(Boolean) : []

const formatEntry = (entry: Record<string, unknown>, fields: string[]): string => {
  const parts = fields.map((field) => {
    const value = entry[field]
    if (Array.isArray(value)) return stringList(value).join(', ')
    return text(value)
  }).filter(Boolean)
  return parts.join(' — ')
}

const formatEntries = (value: unknown, fields: string[]): string => {
  if (!Array.isArray(value)) return ''
  return value
    .filter(isRecord)
    .map((entry) => formatEntry(entry, fields))
    .filter(Boolean)
    .join('\n\n')
}

/** Maps a minimally validated JSON Resume document into Indexer's existing portfolio form values. */
export const fromJsonResume = (doc: unknown, template: TemplateWithMetadata | null): JsonResumeMappedValues => {
  if (!isRecord(doc)) throw new Error('resume.json must contain a JSON object at its root.')

  const basics = isRecord(doc.basics) ? doc.basics as JsonResumeBasics : {}
  const links = [text(basics.url)]
  if (Array.isArray(basics.profiles)) {
    for (const profile of basics.profiles) {
      if (isRecord(profile)) {
        const url = text(profile.url)
        if (url) links.push(url)
      }
    }
  }

  const skills = Array.isArray(doc.skills)
    ? doc.skills
        .filter(isRecord)
        .flatMap((skill) => [text(skill.name), ...stringList(skill.keywords)])
        .filter((value, index, values) => Boolean(value) && values.indexOf(value) === index)
        .join(', ')
    : ''

  const sectionValues: Record<string, string> = {
    work_history: formatEntries(doc.work, ['name', 'position', 'startDate', 'endDate', 'summary']),
    experience: formatEntries(doc.work, ['name', 'position', 'startDate', 'endDate', 'summary']),
    education: formatEntries(doc.education, ['institution', 'studyType', 'area', 'startDate', 'endDate']),
    case_studies: formatEntries(doc.projects, ['name', 'description', 'startDate', 'endDate', 'url']),
    volunteer: formatEntries(doc.volunteer, ['organization', 'position', 'startDate', 'endDate', 'summary']),
    awards: formatEntries(doc.awards, ['title', 'awarder', 'date', 'summary']),
    publications: formatEntries(doc.publications, ['name', 'publisher', 'releaseDate', 'url', 'summary']),
    certifications: formatEntries(doc.certificates, ['name', 'issuer', 'date', 'url']),
    references: formatEntries(doc.references, ['name', 'reference']),
  }

  const fields = template?.metadata?.fields ?? []
  const sections = Object.fromEntries(fields
    .filter((field) => !['bio', 'skills', 'name', 'headline', 'links'].includes(field))
    .map((field) => [field, sectionValues[field] ?? ''])
    .filter(([, value]) => value))

  return {
    name: text(basics.name),
    headline: text(basics.label),
    bio: text(basics.summary),
    skills,
    links: Array.from(new Set(links)).filter(Boolean).join(', '),
    projects: fields.includes('projects') ? projectsFromJsonResume(doc.projects) : [],
    sections,
  }
}

/** JSON Resume `projects[]` entry (https://jsonresume.org/schema). `url` is a single link; `roles` and `keywords` are lists. */
export interface JsonResumeProject {
  name?: string
  description?: string
  roles?: string[]
  keywords?: string[]
  startDate?: string
  endDate?: string
  url?: string
}

/** JSON Resume `projects` → structured projects. `highlights` and `entity` have no equivalent and are dropped. */
export const projectsFromJsonResume = (projects: unknown): Project[] => {
  if (!Array.isArray(projects)) return []
  return projects.filter(isRecord).map((entry) => {
    const role = stringList(entry.roles).join(', ')
    const start = text(entry.startDate)
    const end = text(entry.endDate)
    const url = text(entry.url)
    return {
      title: text(entry.name),
      ...(role ? { role } : {}),
      ...(start || end ? { period: { start, ...(end ? { end } : {}) } } : {}),
      summary: text(entry.description),
      tech: stringList(entry.keywords),
      links: url ? [{ kind: inferPortfolioLinkKind(url), url, label: url.replace(/^https?:\/\//, '') }] : [],
    }
  })
}

/** Structured projects → JSON Resume `projects`. JSON Resume holds one `url`, so only the first link is exported. */
export const projectsToJsonResume = (projects: Project[]): JsonResumeProject[] =>
  projects.map((project) => ({
    name: project.title,
    ...(project.role ? { roles: [project.role] } : {}),
    ...(project.period ? { startDate: project.period.start, ...(project.period.end ? { endDate: project.period.end } : {}) } : {}),
    ...(project.summary ? { description: project.summary } : {}),
    ...(project.tech.length > 0 ? { keywords: project.tech } : {}),
    ...(project.links[0]?.url ? { url: project.links[0].url } : {}),
  }))

/** JSON Resume `work[]` entry (https://jsonresume.org/schema). `endDate` absent means current. */
export interface JsonResumeWork {
  name?: string
  position?: string
  url?: string
  startDate?: string
  endDate?: string
  summary?: string
}

/** JSON Resume `education[]` entry. */
export interface JsonResumeEducation {
  institution?: string
  url?: string
  area?: string
  studyType?: string
  startDate?: string
  endDate?: string
}

/** JSON Resume `work` → structured experience. Missing dates become `''`, which validation then reports. */
export const positionsFromJsonResume = (work: unknown): Position[] => {
  if (!Array.isArray(work)) return []
  return work.filter(isRecord).map((entry) => ({
    company: text(entry.name),
    title: text(entry.position),
    startDate: text(entry.startDate),
    ...(text(entry.endDate) ? { endDate: text(entry.endDate) } : {}),
    ...(text(entry.summary) ? { summary: text(entry.summary) } : {}),
    ...(text(entry.url) ? { url: text(entry.url) } : {}),
  }))
}

/** Structured experience → JSON Resume `work`. Empty optional fields are omitted; `employmentType` has no JSON Resume equivalent and is dropped. */
export const positionsToJsonResume = (positions: Position[]): JsonResumeWork[] =>
  positions.map((position) => ({
    name: position.company,
    position: position.title,
    startDate: position.startDate,
    ...(position.endDate ? { endDate: position.endDate } : {}),
    ...(position.summary ? { summary: position.summary } : {}),
    ...(position.url ? { url: position.url } : {}),
  }))

/** JSON Resume `education` → structured education. */
export const studiesFromJsonResume = (education: unknown): Study[] => {
  if (!Array.isArray(education)) return []
  return education.filter(isRecord).map((entry) => ({
    institution: text(entry.institution),
    startDate: text(entry.startDate),
    ...(text(entry.endDate) ? { endDate: text(entry.endDate) } : {}),
    ...(text(entry.studyType) ? { studyType: text(entry.studyType) } : {}),
    ...(text(entry.area) ? { area: text(entry.area) } : {}),
    ...(text(entry.url) ? { url: text(entry.url) } : {}),
  }))
}

/** Structured education → JSON Resume `education`. */
export const studiesToJsonResume = (studies: Study[]): JsonResumeEducation[] =>
  studies.map((study) => ({
    institution: study.institution,
    startDate: study.startDate,
    ...(study.endDate ? { endDate: study.endDate } : {}),
    ...(study.studyType ? { studyType: study.studyType } : {}),
    ...(study.area ? { area: study.area } : {}),
    ...(study.url ? { url: study.url } : {}),
  }))

/** JSON Resume `projects[]` entry. */
export interface JsonResumeProject {
  name?: string
  description?: string
  keywords?: string[]
  roles?: string[]
  startDate?: string
  endDate?: string
  url?: string
}

/** JSON Resume `projects` → structured projects. The single `url` becomes one link; a missing title is left for validation. */
export const projectsFromJsonResume = (projects: unknown): Project[] => {
  if (!Array.isArray(projects)) return []
  return projects.filter(isRecord).map((entry) => {
    const title = text(entry.name)
    const role = stringList(entry.roles).join(', ')
    const start = text(entry.startDate)
    const end = text(entry.endDate)
    const url = text(entry.url)
    return {
      title,
      ...(role ? { role } : {}),
      ...(start ? { period: { start, ...(end ? { end } : {}) } } : {}),
      summary: text(entry.description),
      tech: stringList(entry.keywords),
      links: url ? [{ kind: inferPortfolioLinkKind(url), url, label: title || url }] : [],
    }
  })
}

/** Structured projects → JSON Resume `projects`. JSON Resume has one `url`, so only the first link is exported; link labels and kinds are dropped. */
export const projectsToJsonResume = (projects: Project[]): JsonResumeProject[] =>
  projects.map((project) => {
    const url = project.links.find((link) => link.url.trim())?.url.trim()
    return {
      name: project.title,
      description: project.summary,
      ...(project.role ? { roles: [project.role] } : {}),
      ...(project.period ? { startDate: project.period.start } : {}),
      ...(project.period?.end ? { endDate: project.period.end } : {}),
      ...(project.tech.length > 0 ? { keywords: project.tech } : {}),
      ...(url ? { url } : {}),
    }
  })

/** Parses and minimally validates a JSON Resume document for the import preview. */
export const parseJsonResume = (textDocument: string): unknown => {
  let doc: unknown
  try {
    doc = JSON.parse(textDocument)
  } catch {
    throw new Error('resume.json is not valid JSON. Check for missing quotes, commas, or brackets.')
  }
  if (!isRecord(doc)) throw new Error('resume.json must contain a JSON object at its root.')

  const basics = isRecord(doc.basics) ? doc.basics : null
  if (!basics) throw new Error('Missing "basics" object. Add at least basics.name and basics.summary.')

  if ('name' in basics && typeof basics.name !== 'string') throw new Error('basics.name must be a string.')
  if ('label' in basics && typeof basics.label !== 'string') throw new Error('basics.label must be a string.')
  if ('summary' in basics && typeof basics.summary !== 'string') throw new Error('basics.summary must be a string.')
  if ('url' in basics && typeof basics.url !== 'string') throw new Error('basics.url must be a string.')
  if ('profiles' in basics && basics.profiles !== undefined && !Array.isArray(basics.profiles)) {
    throw new Error('basics.profiles must be an array.')
  }

  for (const key of ['skills', 'work', 'education', 'projects', 'volunteer', 'awards', 'publications', 'certificates', 'references'] as const) {
    if (key in doc && doc[key] !== undefined && !Array.isArray(doc[key])) {
      throw new Error(`"${key}" must be an array when provided.`)
    }
  }

  return doc
}

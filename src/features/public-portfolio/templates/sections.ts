import type { PortfolioContent } from '@/types'

/**
 * Free-text sections to render. Once structured `projects` exist they replace the legacy
 * `sections.projects` text, so the same work is not shown twice. Legacy documents keep it.
 */
export const sectionsWithoutLegacyProjects = (content: Pick<PortfolioContent, 'projects' | 'sections'>): Record<string, string> => {
  if (!Array.isArray(content.projects) || content.projects.length === 0) return content.sections
  return Object.fromEntries(Object.entries(content.sections).filter(([key]) => key !== 'projects'))
}

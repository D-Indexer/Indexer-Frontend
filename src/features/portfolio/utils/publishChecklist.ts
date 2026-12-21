import type { PortfolioContent, TemplateMetadata } from '@/types'
import { humanizeField } from '@/utils/format'

/** Guidance thresholds. These are advisory: exceeding them only produces a warning. */
export const BIO_GUIDANCE_MIN_LENGTH = 80
export const BIO_GUIDANCE_MAX_LENGTH = 1200
export const HEADLINE_GUIDANCE_MAX_LENGTH = 120

/** Map of URL → reachable. A missing entry means the URL was not checked. */
export type LinkReachability = Record<string, boolean>

export type PublishChecklistSeverity = 'warning' | 'info'

export interface PublishChecklistItem {
  id: string
  severity: PublishChecklistSeverity
  message: string
}

interface PublishChecklistInput {
  content: PortfolioContent
  /** Template metadata; `null` when it could not be resolved, which skips field coverage. */
  metadata: TemplateMetadata | null
  /** Result of a backend link check. `null`/`undefined` means reachability was not checked. */
  reachability?: LinkReachability | null
}

const normalizeUrl = (url: string) => url.trim().replace(/\/+$/, '').toLowerCase()

const isEmpty = (value: string | undefined) => (value ?? '').trim().length === 0

/** Template fields that are not filled by the content document. `bio` and `skills` are core fields. */
export const getMissingTemplateFields = (content: PortfolioContent, fields: string[]): string[] =>
  fields.filter((field) => {
    if (field === 'bio') return isEmpty(content.bio)
    if (field === 'skills') return content.skills.length === 0
    return isEmpty(content.sections[field])
  })

/**
 * Non-blocking checks run before the sign step. Schema validation stays in the form; these items
 * only warn about avoidable mistakes such as empty template fields or broken links.
 */
export const buildPublishChecklist = ({ content, metadata, reachability }: PublishChecklistInput): PublishChecklistItem[] => {
  const items: PublishChecklistItem[] = []

  if (metadata) {
    const missing = getMissingTemplateFields(content, metadata.fields)
    if (missing.length > 0) {
      items.push({
        id: 'template-fields',
        severity: 'warning',
        message: `${metadata.name} template fields left empty: ${missing.map(humanizeField).join(', ')}.`,
      })
    }
  }

  const bioLength = content.bio.trim().length
  if (bioLength > 0 && bioLength < BIO_GUIDANCE_MIN_LENGTH) {
    items.push({
      id: 'bio-short',
      severity: 'warning',
      message: `Bio is ${bioLength} characters; ${BIO_GUIDANCE_MIN_LENGTH}+ helps visitors understand your work.`,
    })
  }
  if (bioLength > BIO_GUIDANCE_MAX_LENGTH) {
    items.push({
      id: 'bio-long',
      severity: 'warning',
      message: `Bio is ${bioLength} characters; consider keeping it under ${BIO_GUIDANCE_MAX_LENGTH}.`,
    })
  }
  if (content.headline.trim().length > HEADLINE_GUIDANCE_MAX_LENGTH) {
    items.push({
      id: 'headline-long',
      severity: 'warning',
      message: `Headline is longer than ${HEADLINE_GUIDANCE_MAX_LENGTH} characters; keep it to one line.`,
    })
  }

  const links = content.links.map((link) => link.trim()).filter(Boolean)

  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const link of links) {
    const key = normalizeUrl(link)
    if (seen.has(key)) duplicates.add(link)
    else seen.add(key)
  }
  if (duplicates.size > 0) {
    items.push({ id: 'links-duplicate', severity: 'warning', message: `Duplicate links: ${[...duplicates].join(', ')}.` })
  }

  const insecure = links.filter((link) => /^http:\/\//i.test(link))
  if (insecure.length > 0) {
    items.push({ id: 'links-http', severity: 'warning', message: `Use https:// for: ${insecure.join(', ')}.` })
  }

  if (links.length > 0) {
    if (reachability) {
      const unreachable = links.filter((link) => reachability[link] === false)
      if (unreachable.length > 0) {
        items.push({ id: 'links-unreachable', severity: 'warning', message: `Could not reach: ${unreachable.join(', ')}.` })
      }
    } else {
      items.push({
        id: 'links-unchecked',
        severity: 'info',
        message: 'Links were not checked for reachability: no backend link check is available.',
      })
    }
  }

  return items
}

export const hasPublishWarnings = (items: PublishChecklistItem[]) => items.some((item) => item.severity === 'warning')

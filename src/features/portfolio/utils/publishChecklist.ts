import type { PortfolioContent, TemplateMetadata } from '@/types'
import { humanizeField } from '@/utils/format'

/** Guidance thresholds. Warnings only: authors may publish after acknowledging them. */
export const HEADLINE_MAX_CHARS = 120
export const BIO_MIN_CHARS = 40
export const BIO_MAX_CHARS = 1500

export type PublishChecklistSeverity = 'error' | 'warning' | 'info'

export interface PublishChecklistItem {
  id: string
  severity: PublishChecklistSeverity
  message: string
}

export interface PublishChecklistResult {
  /** Schema errors. Publishing must not proceed. */
  errors: PublishChecklistItem[]
  /** Guidance the author should review; publishing is allowed once acknowledged. */
  warnings: PublishChecklistItem[]
  /** Checks that could not run, with the reason. */
  info: PublishChecklistItem[]
}

const isFilled = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value.length > 0 : (value ?? '').trim().length > 0

/** Core fields map to their dedicated inputs; any other template field is a free-text section. */
const isTemplateFieldFilled = (field: string, content: PortfolioContent) => {
  switch (field) {
    case 'bio':
      return isFilled(content.bio)
    case 'headline':
      return isFilled(content.headline)
    case 'name':
      return isFilled(content.name)
    case 'skills':
      return isFilled(content.skills)
    case 'links':
      return isFilled(content.links)
    default:
      return isFilled(content.sections[field])
  }
}

const normalizeLinkKey = (url: string) => url.trim().toLowerCase().replace(/\/+$/, '')

/**
 * Pre-publish checklist. Publishing is permanent on IPFS and costs a transaction, so this flags
 * avoidable mistakes before the sign step. Link reachability cannot be checked from the browser
 * (CORS) and no backend proxy exists yet, so it is reported as skipped rather than passed.
 */
export const runPublishChecklist = (content: PortfolioContent, metadata: TemplateMetadata | null): PublishChecklistResult => {
  const errors: PublishChecklistItem[] = []
  const warnings: PublishChecklistItem[] = []
  const info: PublishChecklistItem[] = []

  if (!Number.isInteger(content.template_id) || content.template_id <= 0) {
    errors.push({ id: 'schema-template-id', severity: 'error', message: 'The selected template ID is invalid.' })
  }

  if (!metadata) {
    info.push({
      id: 'template-metadata-unavailable',
      severity: 'info',
      message: 'Template coverage was not checked because this template’s metadata is unavailable.',
    })
  } else {
    for (const field of metadata.fields) {
      if (!isTemplateFieldFilled(field, content)) {
        warnings.push({
          id: `template-field-${field}`,
          severity: 'warning',
          message: `The template field “${humanizeField(field)}” is empty.`,
        })
      }
    }
  }

  const headlineLength = content.headline.trim().length
  if (headlineLength > HEADLINE_MAX_CHARS) {
    warnings.push({
      id: 'headline-long',
      severity: 'warning',
      message: `The headline is ${headlineLength} characters; keep it under ${HEADLINE_MAX_CHARS}.`,
    })
  }

  const bioLength = content.bio.trim().length
  if (bioLength > 0 && bioLength < BIO_MIN_CHARS) {
    warnings.push({
      id: 'bio-short',
      severity: 'warning',
      message: `The bio is ${bioLength} characters; aim for at least ${BIO_MIN_CHARS}.`,
    })
  } else if (bioLength > BIO_MAX_CHARS) {
    warnings.push({
      id: 'bio-long',
      severity: 'warning',
      message: `The bio is ${bioLength} characters; consider keeping it under ${BIO_MAX_CHARS}.`,
    })
  }

  const seen = new Map<string, number>()
  content.links.forEach((url, index) => {
    const key = normalizeLinkKey(url)
    if (!key) return
    const count = (seen.get(key) ?? 0) + 1
    seen.set(key, count)
    if (count === 2) {
      warnings.push({ id: `link-duplicate-${index}`, severity: 'warning', message: `The link ${url.trim()} is listed more than once.` })
    }
    if (/^http:\/\//i.test(url.trim())) {
      warnings.push({
        id: `link-http-${index}`,
        severity: 'warning',
        message: `The link ${url.trim()} uses http://. https:// is recommended.`,
      })
    }
  })

  if (content.links.some((url) => url.trim())) {
    info.push({
      id: 'link-reachability-skipped',
      severity: 'info',
      message:
        'Link reachability was not checked. Browsers block direct cross-origin requests, and the backend has no link-check endpoint yet.',
    })
  }

  return { errors, warnings, info }
}

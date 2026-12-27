import type { PortfolioContent, PortfolioLinkKind } from '@/types'
import type { ExportProvenance } from './types'

/** JSON Resume v1.0.0 schema, the version the importer in `../jsonResume.ts` reads. */
export const JSON_RESUME_SCHEMA_URL = 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json'

const NETWORK_BY_KIND: Record<PortfolioLinkKind, string> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  website: 'Website',
  email: 'Email',
  other: 'Other',
}

export interface JsonResumeDocument {
  $schema: string
  basics: {
    name: string
    label?: string
    summary?: string
    url?: string
    profiles?: { network: string; url: string }[]
  }
  skills?: { name: string }[]
  meta?: { canonical: string }
}

/**
 * Builds a JSON Resume document. The first link becomes `basics.url` and the rest become `profiles`,
 * which is the layout `fromJsonResume` reads back, so links keep their order on import.
 * Free-form `sections` have no JSON Resume equivalent and are not exported.
 */
export const toJsonResume = (content: PortfolioContent, provenance?: ExportProvenance): JsonResumeDocument => {
  const kindByUrl = new Map((content.link_meta ?? []).map((link): [string, PortfolioLinkKind] => [link.url, link.kind]))
  const networkFor = (url: string) => NETWORK_BY_KIND[kindByUrl.get(url) ?? 'website']
  const [firstLink, ...otherLinks] = content.links

  const basics: JsonResumeDocument['basics'] = { name: content.name }
  if (content.headline) basics.label = content.headline
  if (content.bio) basics.summary = content.bio
  if (firstLink) basics.url = firstLink
  if (otherLinks.length > 0) basics.profiles = otherLinks.map((url) => ({ network: networkFor(url), url }))

  const document: JsonResumeDocument = { $schema: JSON_RESUME_SCHEMA_URL, basics }
  if (content.skills.length > 0) document.skills = content.skills.map((name) => ({ name }))
  if (provenance) document.meta = { canonical: provenance.verificationUrl }
  return document
}

/** Serialises the JSON Resume document with two-space indentation and a trailing newline. */
export const serializeJsonResume = (content: PortfolioContent, provenance?: ExportProvenance): string =>
  `${JSON.stringify(toJsonResume(content, provenance), null, 2)}\n`

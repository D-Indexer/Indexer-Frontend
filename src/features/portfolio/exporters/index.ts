import type { PortfolioContent } from '@/types'
import { serializeJsonResume } from './jsonResume'
import { toMarkdown } from './markdown'
import type { ExportProvenance } from './types'
import { toVCard } from './vCard'

export { serializeJsonResume, toJsonResume } from './jsonResume'
export { toMarkdown } from './markdown'
export type { ExportProvenance } from './types'
export { escapeVCardText, foldVCardLine, toVCard } from './vCard'

export interface PortfolioExportFormat {
  id: 'vcard' | 'json-resume' | 'markdown'
  label: string
  extension: string
  mimeType: string
  serialize: (content: PortfolioContent, provenance?: ExportProvenance) => string
}

export const portfolioExportFormats: PortfolioExportFormat[] = [
  { id: 'vcard', label: 'vCard contact (.vcf)', extension: 'vcf', mimeType: 'text/vcard', serialize: toVCard },
  { id: 'json-resume', label: 'JSON Resume (.json)', extension: 'resume.json', mimeType: 'application/json', serialize: serializeJsonResume },
  { id: 'markdown', label: 'Markdown (.md)', extension: 'md', mimeType: 'text/markdown', serialize: toMarkdown },
]

/** Produces `jane.folder.vcf` from a folder name such as `jane.folder`. */
export const exportFilename = (folderName: string, extension: string): string =>
  `${folderName.replace(/\.folder$/, '')}.folder.${extension}`

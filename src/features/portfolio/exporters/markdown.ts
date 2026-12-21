import type { PortfolioContent } from '@/types'
import type { ExportProvenance } from './types'

const singleLine = (value: string): string => value.replace(/\s+/g, ' ').trim()

/** Escapes characters that would otherwise close a Markdown link label. */
const linkLabel = (value: string): string => value.replace(/[[\]]/g, '\\$&')

/** Section keys are snake_case template fields, e.g. `work_history` becomes "Work history". */
const sectionTitle = (key: string): string => {
  const words = key.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Builds a Markdown document with YAML front matter for the portfolio. The bio and sections are
 * already in the restricted Markdown subset, so they are written unchanged.
 */
export const toMarkdown = (content: PortfolioContent, provenance?: ExportProvenance): string => {
  const name = singleLine(content.name) || content.folder
  const frontMatter = [
    '---',
    `folder: ${JSON.stringify(content.folder)}`,
    `name: ${JSON.stringify(name)}`,
  ]
  if (content.headline) frontMatter.push(`headline: ${JSON.stringify(singleLine(content.headline))}`)
  if (provenance) {
    frontMatter.push(`cid: ${JSON.stringify(provenance.cid)}`)
    frontMatter.push(`source: ${JSON.stringify(provenance.verificationUrl)}`)
  }
  frontMatter.push('---')

  const body: string[] = [`# ${name}`]
  if (content.headline) body.push(`*${singleLine(content.headline)}*`)
  if (content.bio) body.push(content.bio.trim())
  if (content.skills.length > 0) body.push(`## Skills\n\n${content.skills.map((skill) => `- ${singleLine(skill)}`).join('\n')}`)

  const linkLines = content.links.map((url) => {
    const label = content.link_meta?.find((link) => link.url === url)?.label
    return `- [${linkLabel(label ? singleLine(label) : url)}](<${url}>)`
  })
  if (linkLines.length > 0) body.push(`## Links\n\n${linkLines.join('\n')}`)

  for (const [key, value] of Object.entries(content.sections)) {
    if (value.trim()) body.push(`## ${sectionTitle(key)}\n\n${value.trim()}`)
  }

  return `${frontMatter.join('\n')}\n\n${body.join('\n\n')}\n`
}

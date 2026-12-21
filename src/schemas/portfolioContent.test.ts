import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { demoPortfolioContent } from '@/data/fixtures'
import { isPortfolioContent, portfolioContentJsonSchema } from './portfolioContent'

const schemaPath = fileURLToPath(new URL('../../public/schemas/portfolio-content.v1.json', import.meta.url))
const schemaText = `${JSON.stringify(portfolioContentJsonSchema, null, 2)}\n`

describe('PortfolioContent schema', () => {
  // `npm run schema:portfolio` regenerates the published file from the source schema.
  if (process.env.UPDATE_PORTFOLIO_SCHEMA === '1') writeFileSync(schemaPath, schemaText)

  it('keeps the published JSON Schema in sync with the source schema', () => {
    expect(readFileSync(schemaPath, 'utf8')).toBe(schemaText)
  })

  it('accepts the demo fixture', () => {
    expect(isPortfolioContent(demoPortfolioContent)).toBe(true)
  })

  it('treats link_meta, content_format and private_sections as optional', () => {
    const legacy = Object.fromEntries(
      Object.entries(demoPortfolioContent).filter(([key]) => key !== 'link_meta' && key !== 'content_format'),
    )
    expect(isPortfolioContent(legacy)).toBe(true)
  })

  it('rejects documents that violate the shape', () => {
    expect(isPortfolioContent({ ...demoPortfolioContent, schema_version: 2 })).toBe(false)
    expect(isPortfolioContent({ ...demoPortfolioContent, sections: { projects: 1 } })).toBe(false)
    expect(isPortfolioContent({ ...demoPortfolioContent, content_format: 'html' })).toBe(false)
    expect(isPortfolioContent({ ...demoPortfolioContent, link_meta: [{ kind: 'fax', url: 'u', label: 'l' }] })).toBe(false)
    expect(isPortfolioContent({ ...demoPortfolioContent, private_sections: { alg: 'AES-GCM-256', iv: 'x' } })).toBe(false)
    expect(isPortfolioContent(null)).toBe(false)
  })
})

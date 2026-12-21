import { describe, expect, it } from 'vitest'
import type { PortfolioContent } from '@/types'
import { developerTemplate } from '@/testing/fixtures'
import { fromJsonResume, parseJsonResume } from '../jsonResume'
import { toMarkdown } from './markdown'
import { toJsonResume } from './jsonResume'
import { escapeVCardText, foldVCardLine, toVCard } from './vCard'
import { exportFilename } from './index'

const content: PortfolioContent = {
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane Doe',
  headline: 'Engineer, Stellar; Soroban',
  bio: 'Builds tools.\n\nLikes **Rust**, and TypeScript.',
  skills: ['Rust', 'Soroban, contracts', 'Frontend'],
  links: ['https://github.com/jane', 'https://jane.example/blog', 'mailto:jane@example.com'],
  link_meta: [
    { kind: 'github', url: 'https://github.com/jane', label: 'GitHub' },
    { kind: 'website', url: 'https://jane.example/blog', label: 'Blog [draft]' },
    { kind: 'email', url: 'mailto:jane@example.com', label: 'Email' },
  ],
  sections: { projects: 'Escrow — Soroban contract', work_history: 'Acme — CTO' },
  updated_at: '2026-11-09T22:23:52.000Z',
}

const provenance = {
  cid: 'bafkreie33ewzcjvpo3gldpvqgevtoy4oaygkqri3cwxqr6o6lsqc4jqvwu',
  verificationUrl: 'https://folder.example/p/jane.folder',
}

/** Undoes RFC 6350 §3.2 folding so each logical line can be compared. */
const unfold = (text: string): string[] => text.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean)

describe('vCard exporter (RFC 6350)', () => {
  it('starts with BEGIN/VERSION and ends with END, using CRLF line endings', () => {
    const vcard = toVCard(content, provenance)
    expect(vcard.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\n')).toBe(true)
    expect(vcard.endsWith('END:VCARD\r\n')).toBe(true)
    expect(vcard.replace(/\r\n /g, '')).not.toMatch(/(?<!\r)\n/)
  })

  it('maps fields and provenance to FN, TITLE, NOTE, CATEGORIES, URL and SOURCE', () => {
    const lines = unfold(toVCard(content, provenance))
    expect(lines).toContain('FN:Jane Doe')
    expect(lines).toContain('TITLE:Engineer\\, Stellar\\; Soroban')
    expect(lines).toContain('NOTE:Builds tools.\\n\\nLikes **Rust**\\, and TypeScript.')
    expect(lines).toContain('CATEGORIES:Rust,Soroban\\, contracts,Frontend')
    expect(lines).toContain('URL:https://github.com/jane')
    expect(lines).toContain('URL:mailto:jane@example.com')
    expect(lines).toContain(`NOTE:Portfolio IPFS CID: ${provenance.cid}`)
    expect(lines).toContain('SOURCE:https://folder.example/p/jane.folder')
  })

  it('omits provenance lines when no provenance is given and falls back to the folder for FN', () => {
    const lines = unfold(toVCard({ ...content, name: '  ' }))
    expect(lines).toContain('FN:jane.folder')
    expect(lines.some((line) => line.startsWith('SOURCE:'))).toBe(false)
    expect(lines.some((line) => line.includes('IPFS CID'))).toBe(false)
  })

  it('escapes backslash, comma, semicolon and newline in text values', () => {
    expect(escapeVCardText('a\\b,c;d\ne\r\nf')).toBe('a\\\\b\\,c\\;d\\ne\\nf')
  })

  it('folds lines to 75 octets or fewer and never splits a multi-byte character', () => {
    const long = `NOTE:${'é'.repeat(80)}✓`
    const folded = foldVCardLine(long)
    for (const physical of folded.split('\r\n')) {
      expect(new TextEncoder().encode(physical).length).toBeLessThanOrEqual(75)
    }
    expect(folded.split('\r\n').slice(1).every((part) => part.startsWith(' '))).toBe(true)
    expect(unfold(folded)).toEqual([long])
  })

  it('keeps a short line unfolded', () => {
    expect(foldVCardLine('FN:Jane')).toBe('FN:Jane')
  })
})

describe('JSON Resume exporter', () => {
  it('produces a schema-shaped document with basics, profiles, skills and canonical meta', () => {
    const doc = toJsonResume(content, provenance)
    expect(doc.$schema).toMatch(/resume-schema\/v1\.0\.0\/schema\.json$/)
    expect(doc.basics).toEqual({
      name: 'Jane Doe',
      label: 'Engineer, Stellar; Soroban',
      summary: content.bio,
      url: 'https://github.com/jane',
      profiles: [
        { network: 'Website', url: 'https://jane.example/blog' },
        { network: 'Email', url: 'mailto:jane@example.com' },
      ],
    })
    expect(doc.skills).toEqual([{ name: 'Rust' }, { name: 'Soroban, contracts' }, { name: 'Frontend' }])
    expect(doc.meta).toEqual({ canonical: provenance.verificationUrl })
  })

  it('round-trips the supported fields through the importer', () => {
    const doc = parseJsonResume(JSON.stringify(toJsonResume(content, provenance)))
    expect(fromJsonResume(doc, developerTemplate)).toMatchObject({
      name: content.name,
      headline: content.headline,
      bio: content.bio,
      skills: content.skills.join(', '),
      links: content.links.join(', '),
    })
  })

  it('round-trips minimal portfolios without optional fields', () => {
    const minimal: PortfolioContent = { ...content, headline: '', bio: '', skills: [], links: [], link_meta: undefined, sections: {} }
    const doc = parseJsonResume(JSON.stringify(toJsonResume(minimal)))
    expect(fromJsonResume(doc, developerTemplate)).toMatchObject({ name: 'Jane Doe', headline: '', bio: '', skills: '', links: '' })
  })
})

describe('Markdown exporter', () => {
  it('writes YAML front matter with the CID and source, then the body', () => {
    const markdown = toMarkdown(content, provenance)
    expect(markdown.startsWith('---\nfolder: "jane.folder"\nname: "Jane Doe"\n')).toBe(true)
    expect(markdown).toContain(`cid: "${provenance.cid}"\nsource: "https://folder.example/p/jane.folder"\n---`)
    expect(markdown).toContain('# Jane Doe')
    expect(markdown).toContain('## Skills\n\n- Rust\n- Soroban, contracts\n- Frontend')
    expect(markdown).toContain('- [GitHub](<https://github.com/jane>)')
    expect(markdown).toContain('- [Blog \\[draft\\]](<https://jane.example/blog>)')
    expect(markdown).toContain('## Projects\n\nEscrow — Soroban contract')
    expect(markdown).toContain('## Work history\n\nAcme — CTO')
  })

  it('omits the front matter provenance keys when none are given', () => {
    const markdown = toMarkdown(content)
    expect(markdown).not.toMatch(/^cid:/m)
    expect(markdown).not.toMatch(/^source:/m)
  })
})

describe('exportFilename', () => {
  it('builds <name>.folder.<extension> from the folder name', () => {
    expect(exportFilename('jane.folder', 'vcf')).toBe('jane.folder.vcf')
    expect(exportFilename('jane', 'md')).toBe('jane.folder.md')
  })
})

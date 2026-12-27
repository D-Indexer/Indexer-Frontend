import { describe, expect, it } from 'vitest'
import { badgeSnippets, badgeUrl } from './badge'

describe('badgeUrl', () => {
  it('builds the light badge URL for a folder and encodes the name', () => {
    expect(badgeUrl('https://api.folder.example/', 'jane.folder', 'light')).toBe('https://api.folder.example/badge/jane.folder.svg')
    expect(badgeUrl('https://api.folder.example', 'a b/c', 'light')).toBe('https://api.folder.example/badge/a%20b%2Fc.svg')
  })

  it('adds the dark theme query parameter', () => {
    expect(badgeUrl('https://api.folder.example', 'jane.folder', 'dark')).toBe('https://api.folder.example/badge/jane.folder.svg?theme=dark')
  })
})

describe('badgeSnippets', () => {
  it('links the badge to the canonical page in Markdown and HTML', () => {
    const badge = 'https://api.folder.example/badge/jane.folder.svg'
    const page = 'https://folder.example/p/jane.folder'
    const snippets = badgeSnippets({ badge, page })
    expect(snippets.markdown).toBe(`[![Verified on Stellar](${badge})](${page})`)
    expect(snippets.html).toBe(`<a href="${page}"><img src="${badge}" alt="Verified on Stellar" /></a>`)
  })
})

import { describe, expect, it } from 'vitest'
import { badgeImageUrl, badgeSnippets } from './badge'

describe('badgeImageUrl', () => {
  it('builds the SVG badge URL under the backend base URL with the theme', () => {
    expect(badgeImageUrl('jane.folder', 'dark', 'https://api.example/')).toBe('https://api.example/badge/jane.folder.svg?theme=dark')
  })

  it('encodes the folder name', () => {
    expect(badgeImageUrl('a b/c', 'light', 'https://api.example')).toBe('https://api.example/badge/a%20b%2Fc.svg?theme=light')
  })
})

describe('badgeSnippets', () => {
  it('escapes HTML attribute values', () => {
    const { html } = badgeSnippets('https://api.example/badge/x.svg?theme=light&a="1"', 'https://folder.example/p/x<y>')
    expect(html).toBe(
      '<a href="https://folder.example/p/x&lt;y&gt;"><img src="https://api.example/badge/x.svg?theme=light&amp;a=&quot;1&quot;" alt="Verified on Stellar" /></a>',
    )
  })
})

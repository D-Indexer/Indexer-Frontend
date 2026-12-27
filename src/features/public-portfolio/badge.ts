import { env } from '@/config/env'

export type BadgeTheme = 'light' | 'dark'

export const BADGE_ALT = 'Verified on Stellar'

/** URL of the server-rendered SVG badge for a folder. The backend performs the on-chain check (see docs/badges.md). */
export const badgeImageUrl = (folderName: string, theme: BadgeTheme, apiUrl: string = env.apiUrl): string =>
  `${apiUrl.replace(/\/+$/, '')}/badge/${encodeURIComponent(folderName)}.svg?theme=${theme}`

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Markdown and HTML snippets that embed the badge and link it to the canonical public page. */
export const badgeSnippets = (imageUrl: string, pageUrl: string) => ({
  markdown: `[![${BADGE_ALT}](${imageUrl})](${pageUrl})`,
  html: `<a href="${escapeHtml(pageUrl)}"><img src="${escapeHtml(imageUrl)}" alt="${BADGE_ALT}" /></a>`,
})

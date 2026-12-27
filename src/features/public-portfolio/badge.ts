/** Light or dark rendering of the "Verified on Stellar" badge. See `docs/badges.md`. */
export type BadgeTheme = 'light' | 'dark'

export const BADGE_ALT = 'Verified on Stellar'

/**
 * Indexer-Backend URL of the badge SVG for a folder. The backend performs the on-chain verification and serves the
 * result; the frontend never decides the badge state itself.
 */
export const badgeUrl = (apiUrl: string, folderName: string, theme: BadgeTheme): string => {
  const base = apiUrl.replace(/\/+$/, '')
  const query = theme === 'dark' ? '?theme=dark' : ''
  return `${base}/badge/${encodeURIComponent(folderName)}.svg${query}`
}

/** Markdown and HTML snippets that embed the badge and link it to the canonical public page. */
export const badgeSnippets = ({ badge, page }: { badge: string; page: string }) => ({
  markdown: `[![${BADGE_ALT}](${badge})](${page})`,
  html: `<a href="${page}"><img src="${badge}" alt="${BADGE_ALT}" /></a>`,
})

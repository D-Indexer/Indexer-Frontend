/** Shown wherever a write action is blocked because the app is framed by another site. */
export const FRAMED_BLOCK_REASON =
  'Folder is open inside another site, so on-chain actions are disabled. Open it directly in your browser to continue.'

/**
 * True when the app is framed by another page on a non-embed route. The `frame-ancestors 'none'`
 * header (public/_headers, docs/embed.md) is the primary defence; this runtime check covers hosts
 * that strip or cannot set headers, such as some IPFS gateways.
 */
export const isFramedOutsideEmbed = (): boolean => {
  if (typeof window === 'undefined') return false
  const { pathname } = window.location
  if (pathname === '/embed' || pathname.startsWith('/embed/')) return false
  return window.top !== window.self
}

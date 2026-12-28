/**
 * Single source of truth for every route in the app.
 *
 * `path` is the concrete router path, `template` is the fixed string reported to analytics/RUM
 * (never a concrete identifier), and `key` is the stable identifier used by `appRoutes`.
 */
export const routeManifest = [
  { key: 'home', path: '/', template: '/' },
  { key: 'dashboard', path: '/dashboard', template: '/dashboard' },
  { key: 'templates', path: '/templates', template: '/templates' },
  { key: 'explore', path: '/explore', template: '/explore' },
  { key: 'publicByAddress', path: '/a/:address', template: '/a/:address' },
  { key: 'publicPortfolio', path: '/p/:folderName', template: '/p/:folderName' },
  { key: 'settings', path: '/settings', template: '/settings' },
  { key: 'status', path: '/status', template: '/status' },
] as const

export type RouteKey = (typeof routeManifest)[number]['key']

export type RouteTemplate = (typeof routeManifest)[number]['template'] | '*'

export const notFoundTemplate: RouteTemplate = '*'

const routeByKey = Object.fromEntries(routeManifest.map((route) => [route.key, route.path])) as Record<
  RouteKey,
  string
>

export const appRoutes = {
  home: '/',
  dashboard: '/dashboard',
  templates: '/templates',
  publicByAddress: '/a/:address',
  explore: '/explore',
  help: '/help',
  publicPortfolio: '/p/:folderName',
  publicPortfolioFor: (folderName: string) => `/p/${encodeURIComponent(folderName)}`,
} as const

/**
 * Route templates used for analytics. Only these fixed strings are ever reported, so folder
 * names, addresses and other identifiers never leave the browser.
 */
export const routeTemplates = {
  ...(Object.fromEntries(routeManifest.map((route) => [route.key, route.template])) as Record<
    RouteKey,
    RouteTemplate
  >),
  notFound: notFoundTemplate,
}

/** Maps a concrete pathname to its route template. */
export const toRouteTemplate = (pathname: string): RouteTemplate => {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  for (const route of routeManifest) {
    if (!route.path.includes(':')) {
      if (normalized === route.path) return route.template
      continue
    }
    const pattern = new RegExp(
      `^${route.path
        .split('/')
        .map((segment) => (segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
        .join('/')}$`,
    )
    if (pattern.test(normalized)) return route.template
  }
  return routeTemplates.notFound
}

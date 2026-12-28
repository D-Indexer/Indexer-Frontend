import { createBrowserRouter, createHashRouter, type Router } from 'react-router-dom'
import { App } from '@/App'

export type RouterMode = 'hash' | 'history'

export interface AppRouterOptions {
  /** Explicit override; when omitted the mode is inferred from the deployment. */
  mode?: RouterMode
  /** Pathname the app is served under, e.g. `/ipfs/<cid>/`. */
  pathname?: string
  /** Base URL the app is served under, e.g. `https://gw/ipfs/<cid>/`. */
  baseUrl?: string
}

const IPFS_PATH_PREFIX = /^\/(ipfs|ipns)\//

/** True when the app is served from an IPFS/IPNS path gateway (`/ipfs/<cid>/`, `/ipns/<name>/`). */
export const isIpfsPathGateway = (pathname: string) => IPFS_PATH_PREFIX.test(pathname)

/** Picks hash routing for IPFS path gateways or an explicit `hash` mode, history otherwise. */
export const resolveRouterMode = (options: AppRouterOptions = {}): RouterMode => {
  if (options.mode) return options.mode
  const pathname = options.pathname ?? (typeof window === 'undefined' ? '/' : window.location.pathname)
  return isIpfsPathGateway(pathname) ? 'hash' : 'history'
}

/**
 * Normalises a deployment base path into a router basename: leading slash, no trailing slash,
 * and `/` when the app is served from the domain root.
 */
export const normaliseBasename = (baseUrl?: string): string => {
  const raw = baseUrl ?? (typeof window === 'undefined' ? '/' : window.location.pathname)
  let pathname = raw
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      pathname = new URL(raw).pathname
    } catch {
      pathname = '/'
    }
  }
  const trimmed = pathname.replace(/\/+$/, '')
  if (!trimmed) return '/'
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

export const createAppRouter = (options: AppRouterOptions = {}): Router => {
  // `App` renders the route table; the router only needs a catch-all so every path reaches it.
  const mode = resolveRouterMode(options)
  const basename = normaliseBasename(options.baseUrl ?? options.pathname)
  const routes = [{ path: '*', element: <App /> }]
  // Hash routing keeps deep links inside the gateway path, so no basename is needed there.
  return mode === 'hash'
    ? createHashRouter(routes)
    : createBrowserRouter(routes, { basename })
}

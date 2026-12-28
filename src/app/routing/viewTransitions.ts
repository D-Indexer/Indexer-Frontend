/**
 * View Transitions API helpers for route navigations.
 *
 * Transitions are only started when the browser supports `document.startViewTransition`
 * and the user has not asked for reduced motion. Everything degrades to a plain
 * synchronous update otherwise, so focus management and scroll restoration are untouched.
 */

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => unknown
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

export const supportsViewTransitions = (): boolean => {
  if (typeof document === 'undefined') return false
  return typeof (document as ViewTransitionDocument).startViewTransition === 'function'
}

export const viewTransitionsEnabled = (): boolean =>
  supportsViewTransitions() && !prefersReducedMotion()

/**
 * Runs `update` inside a view transition when allowed, otherwise runs it immediately.
 * Returns the transition object when one was started, or `null`.
 */
export const runViewTransition = (update: () => void): unknown => {
  if (!viewTransitionsEnabled()) {
    update()
    return null
  }
  const doc = document as ViewTransitionDocument
  return doc.startViewTransition?.(update) ?? null
}

/** Shared-element name linking an explore card to the public portfolio header. */
export const portfolioSharedElementName = (folderName: string): string =>
  `portfolio-${encodeURIComponent(folderName)}`

/**
 * Trusted Types (issue #378). `public/_headers` sends `require-trusted-types-for 'script'` with
 * `trusted-types folder-qr-svg`, so the only policy the app may create is `TRUSTED_TYPES_POLICY`.
 * Every DOM sink that receives markup must go through `toTrustedQrSvg` (see `TrustedSvg`).
 * Policy and rollout: `docs/trusted-types.md`.
 */
import { recordServiceEvent } from '@/services/diagnostics/eventLog'

export const TRUSTED_TYPES_POLICY = 'folder-qr-svg'

/** Exactly the markup `qrToSvg` emits. Any other markup is refused, under Trusted Types or not. */
const QR_SVG =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d ]+" role="img" aria-label="[^<>"&]*" shape-rendering="crispEdges"><rect width="\d+" height="\d+" fill="#fff"\/><path d="[Mhvz\d ,-]*" fill="#000"\/><\/svg>$/

const validateQrSvg = (input: string): string => {
  if (!QR_SVG.test(input)) throw new TypeError('Trusted Types: refusing markup that is not QR SVG output')
  return input
}

interface HtmlPolicy {
  createHTML(input: string): string
}

interface TrustedTypesFactory {
  createPolicy(name: string, rules: { createHTML: (input: string) => string }): HtmlPolicy
}

let policy: HtmlPolicy | null = null

const getPolicy = (): HtmlPolicy | null => {
  if (policy) return policy
  const factory = (globalThis as { trustedTypes?: TrustedTypesFactory }).trustedTypes
  if (!factory) return null
  policy = factory.createPolicy(TRUSTED_TYPES_POLICY, { createHTML: validateQrSvg })
  return policy
}

/**
 * Returns QR markup for `dangerouslySetInnerHTML`. Under Trusted Types this is a `TrustedHTML` object,
 * typed as a string because React's `__html` expects one. Without Trusted Types support it is the
 * validated string.
 */
export const toTrustedQrSvg = (svg: string): string => {
  const trusted = getPolicy()
  return trusted ? (trusted.createHTML(svg) as unknown as string) : validateQrSvg(svg)
}

/** Routes Trusted Types violations (report-only or enforced) into the diagnostics buffer. */
export const installTrustedTypesReporting = () => {
  document.addEventListener('securitypolicyviolation', (event) => {
    if (!event.violatedDirective.startsWith('require-trusted-types-for') && !event.violatedDirective.startsWith('trusted-types')) {
      return
    }
    recordServiceEvent({
      kind: 'csp',
      operation: `CSP ${event.violatedDirective}`,
      ok: false,
      durationMs: 0,
      error: event.blockedURI || undefined,
    })
  })
}

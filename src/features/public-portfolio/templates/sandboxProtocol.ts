import type { PortfolioContent } from '@/types'

/** Version of the host <-> sandboxed template postMessage protocol. Bump on any breaking change. */
export const TEMPLATE_PROTOCOL_VERSION = 1

/** Upper bound for a reported frame height, so a hostile template cannot request an unbounded iframe. */
export const MAX_FRAME_HEIGHT = 20_000

const MAX_ERROR_LENGTH = 200

/** Messages the host sends into the frame. */
export interface RenderMessage {
  v: typeof TEMPLATE_PROTOCOL_VERSION
  type: 'render'
  content: PortfolioContent
}

/** Messages the frame sends to the host. */
export type FrameMessage =
  | { v: typeof TEMPLATE_PROTOCOL_VERSION; type: 'ready' }
  | { v: typeof TEMPLATE_PROTOCOL_VERSION; type: 'resize'; height: number }
  | { v: typeof TEMPLATE_PROTOCOL_VERSION; type: 'error'; message: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Validates a message received from a sandboxed frame. Returns `null` for anything that is not a
 * well-formed message of a supported protocol version; callers must ignore `null` results.
 */
export const parseFrameMessage = (data: unknown): FrameMessage | null => {
  if (!isRecord(data) || data.v !== TEMPLATE_PROTOCOL_VERSION) return null

  switch (data.type) {
    case 'ready':
      return { v: TEMPLATE_PROTOCOL_VERSION, type: 'ready' }
    case 'resize': {
      const height = data.height
      if (typeof height !== 'number' || !Number.isFinite(height) || height < 0) return null
      return { v: TEMPLATE_PROTOCOL_VERSION, type: 'resize', height: Math.min(height, MAX_FRAME_HEIGHT) }
    }
    case 'error': {
      const message = typeof data.message === 'string' ? data.message : 'Template error'
      return { v: TEMPLATE_PROTOCOL_VERSION, type: 'error', message: message.slice(0, MAX_ERROR_LENGTH) }
    }
    default:
      return null
  }
}

/** Content Security Policy applied inside the frame: no network, no nested frames, inline script and style only. */
export const TEMPLATE_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

/**
 * Bootstrap injected ahead of a template document. It announces `ready`, forwards script errors,
 * and reports `resize` after each `render`. Templates listen for `{ v, type: 'render', content }`
 * on `window` and must check `event.source === window.parent`.
 */
const bootstrapScript = `(function () {
  var V = ${TEMPLATE_PROTOCOL_VERSION};
  function post(message) { parent.postMessage(Object.assign({ v: V }, message), '*'); }
  function reportSize() {
    var height = Math.ceil(document.documentElement.getBoundingClientRect().height);
    post({ type: 'resize', height: height });
  }
  window.addEventListener('error', function (event) {
    post({ type: 'error', message: String(event.message || 'Template error') });
  });
  window.addEventListener('message', function (event) {
    if (event.source !== parent || !event.data || event.data.v !== V || event.data.type !== 'render') return;
    requestAnimationFrame(reportSize);
  });
  window.addEventListener('load', function () {
    post({ type: 'ready' });
  });
})();`

/**
 * Builds the srcdoc document for a template. The CSP meta tag and bootstrap come first so they apply
 * before any template markup or script runs.
 */
export const buildSandboxDocument = (templateHtml: string): string =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${TEMPLATE_CSP}"><script>${bootstrapScript}</script>${templateHtml}`

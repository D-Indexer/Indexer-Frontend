/**
 * Consent-gated, lazy OpenTelemetry browser tracing (issue #411).
 *
 * - Nothing is loaded or sent until the user opts in (`setTracingConsent(true)`).
 * - The OTLP/HTTP exporter is imported dynamically, so it costs nothing when disabled.
 * - W3C `traceparent` is propagated **only** to the Indexer-Backend origin; requests to
 *   IPFS gateways, Soroban RPC or any other origin never carry trace headers.
 * - Sampling is decided at runtime from `VITE_OTEL_SAMPLE_RATE`.
 */

import { env } from '@/config/env'

export interface TraceContext {
  traceId: string
  spanId: string
  /** W3C `traceparent` header value: `00-<traceId>-<spanId>-<flags>`. */
  traceparent: string
}

const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/
const CONSENT_KEY = 'indexer.otel.consent'

const randomHex = (bytes: number): string => {
  const buffer = new Uint8Array(bytes)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buffer)
  } else {
    for (let i = 0; i < bytes; i += 1) buffer[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 16-byte trace id, never all-zero (invalid per W3C Trace Context). */
export const newTraceId = (): string => {
  let id = randomHex(16)
  while (/^0+$/.test(id)) id = randomHex(16)
  return id
}

/** 8-byte span id, never all-zero. */
export const newSpanId = (): string => {
  let id = randomHex(8)
  while (/^0+$/.test(id)) id = randomHex(8)
  return id
}

export const formatTraceparent = (traceId: string, spanId: string, sampled = true): string =>
  `00-${traceId}-${spanId}-${sampled ? '01' : '00'}`

export const parseTraceparent = (value: string | null | undefined): TraceContext | null => {
  if (!value) return null
  const match = TRACEPARENT.exec(value.trim())
  if (!match) return null
  const [, traceId, spanId] = match
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return null
  return { traceId, spanId, traceparent: value.trim() }
}

/** Origin of the Indexer-Backend, or `null` when it is not configured. */
export const backendOrigin = (apiUrl: string = env.apiUrl): string | null => {
  if (!apiUrl) return null
  try {
    return new URL(apiUrl).origin
  } catch {
    return null
  }
}

/**
 * True only for requests that go to the Indexer-Backend. IPFS gateways, Soroban RPC and
 * third-party origins must never receive `traceparent` (it is a cross-origin identifier).
 */
export const isBackendRequest = (url: string, apiUrl: string = env.apiUrl): boolean => {
  const origin = backendOrigin(apiUrl)
  if (!origin) return false
  try {
    return new URL(url, typeof window === 'undefined' ? undefined : window.location.href).origin === origin
  } catch {
    return false
  }
}

/** Headers to attach to an outgoing request: `traceparent` for the backend, nothing otherwise. */
export const traceHeadersFor = (
  url: string,
  context: TraceContext | null,
  apiUrl: string = env.apiUrl,
): Record<string, string> => {
  if (!context || !isBackendRequest(url, apiUrl)) return {}
  return { traceparent: context.traceparent }
}

let consent = false
let activeTrace: TraceContext | null = null
let exporter: ((span: SpanRecord) => void) | null = null
let initialised = false

export interface SpanRecord {
  name: string
  traceId: string
  spanId: string
  parentSpanId?: string
  startTime: number
  endTime: number
  attributes: Record<string, string | number | boolean>
}

const readStoredConsent = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(CONSENT_KEY) === 'true'
  } catch {
    return false
  }
}

/** Whether tracing is enabled: consent granted, endpoint configured and sampled in. */
export const isTracingEnabled = (): boolean => consent && env.otelEndpoint !== '' && activeTrace !== null

export const getActiveTrace = (): TraceContext | null => (isTracingEnabled() ? activeTrace : null)

/** Trace id for error messages and the diagnostics bundle, or `null` when tracing is off. */
export const currentTraceId = (): string | null => getActiveTrace()?.traceId ?? null

/**
 * Grants or revokes tracing consent. Granting lazily loads the OTLP/HTTP exporter and starts a
 * root trace for the page load when the runtime sample rate accepts it.
 */
export const setTracingConsent = (granted: boolean): void => {
  consent = granted
  try {
    if (typeof localStorage !== 'undefined') {
      if (granted) localStorage.setItem(CONSENT_KEY, 'true')
      else localStorage.removeItem(CONSENT_KEY)
    }
  } catch {
    /* storage unavailable: consent stays in memory for this session */
  }
  if (!granted) {
    activeTrace = null
    exporter = null
    return
  }
  void startTracing()
}

/** Starts tracing if consent was granted and the runtime sample rate accepts this session. */
export const startTracing = async (random: () => number = Math.random): Promise<boolean> => {
  if (!consent || env.otelEndpoint === '') return false
  if (random() >= env.otelSampleRate) return false
  if (!activeTrace) {
    const traceId = newTraceId()
    const spanId = newSpanId()
    activeTrace = { traceId, spanId, traceparent: formatTraceparent(traceId, spanId) }
  }
  if (!initialised) {
    initialised = true
    exporter = await loadExporter()
  }
  return true
}

/** Lazily imports the OTLP/HTTP exporter; returns a no-op sink when it cannot be loaded. */
const loadExporter = async (): Promise<((span: SpanRecord) => void) | null> => {
  try {
    const otlp = await import('@opentelemetry/exporter-trace-otlp-http')
    const { OTLPTraceExporter } = otlp
    const client = new OTLPTraceExporter({ url: env.otelEndpoint })
    return (span: SpanRecord) => {
      client.export(
        [
          {
            name: span.name,
            traceId: span.traceId,
            spanId: span.spanId,
            parentSpanId: span.parentSpanId,
            startTimeUnixNano: span.startTime * 1_000_000,
            endTimeUnixNano: span.endTime * 1_000_000,
            attributes: Object.entries(span.attributes).map(([key, value]) => ({
              key,
              value: { stringValue: String(value) },
            })),
          },
        ],
        () => undefined,
      )
    }
  } catch {
    return null
  }
}

/** Runs `fn` inside a named span, recording duration and attributes. */
export const withSpan = async <T>(
  name: string,
  attributes: Record<string, string | number | boolean>,
  fn: () => Promise<T>,
): Promise<T> => {
  const trace = getActiveTrace()
  if (!trace) return fn()
  const spanId = newSpanId()
  const startTime = Date.now()
  try {
    const result = await fn()
    exporter?.({
      name,
      traceId: trace.traceId,
      spanId,
      parentSpanId: trace.spanId,
      startTime,
      endTime: Date.now(),
      attributes: { ...attributes, 'otel.status_code': 'OK' },
    })
    return result
  } catch (error) {
    exporter?.({
      name,
      traceId: trace.traceId,
      spanId,
      parentSpanId: trace.spanId,
      startTime,
      endTime: Date.now(),
      attributes: {
        ...attributes,
        'otel.status_code': 'ERROR',
        'error.message': error instanceof Error ? error.message : String(error),
      },
    })
    throw error
  }
}

/** Restores consent from storage at boot; does nothing when the user never opted in. */
export const initTracing = (): void => {
  if (readStoredConsent()) setTracingConsent(true)
}

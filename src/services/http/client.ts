import axios, { type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import { traceHeadersFor, getActiveTrace } from '@/services/observability/tracing'
import { sep10Client } from '@/services/stellar/sep10Client'

export interface HttpCacheMetrics {
  hits: number
  misses: number
  revalidated: number
  coalesced: number
}

interface CachedResponse {
  etag: string
  data: unknown
}

const DEFAULT_MAX_ENTRIES = 100

/**
 * Conditional-request cache + in-flight deduplication for backend reads.
 *
 * - Concurrent identical GETs share one network request (keyed by method + URL).
 * - Responses carrying an `ETag` are stored; later GETs send `If-None-Match` and a `304` is
 *   served from the cached body as a cache hit.
 */
export const createHttpCache = (maxEntries = DEFAULT_MAX_ENTRIES) => {
  const entries = new Map<string, CachedResponse>()
  const inFlight = new Map<string, Promise<AxiosResponse>>()
  const metrics: HttpCacheMetrics = { hits: 0, misses: 0, revalidated: 0, coalesced: 0 }

  const keyOf = (config: InternalAxiosRequestConfig) => `${(config.method ?? 'get').toUpperCase()} ${config.url ?? ''}`

  const store = (key: string, etag: string, data: unknown) => {
    entries.delete(key)
    entries.set(key, { etag, data })
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value
      if (oldest === undefined) break
      entries.delete(oldest)
    }
  }

  const readEtag = (headers: unknown): string | null => {
    if (!headers || typeof headers !== 'object') return null
    const get = (headers as { get?: (name: string) => unknown }).get
    const value = typeof get === 'function' ? get.call(headers, 'etag') : (headers as Record<string, unknown>).etag
    return typeof value === 'string' && value.length > 0 ? value : null
  }

  const wrap = (adapter: AxiosAdapter): AxiosAdapter => async (config) => {
    const method = (config.method ?? 'get').toUpperCase()
    if (method !== 'GET') return adapter(config)

    const key = keyOf(config)
    const pending = inFlight.get(key)
    if (pending) {
      metrics.coalesced += 1
      return pending
    }

    const cached = entries.get(key)
    if (cached) config.headers.set('If-None-Match', cached.etag)

    const promise = (async () => {
      try {
        const response = await adapter(config)
        const etag = readEtag(response.headers)
        if (etag) store(key, etag, response.data)
        metrics.misses += 1
        return response
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 304 && cached) {
          metrics.revalidated += 1
          metrics.hits += 1
          return { ...error.response, status: 200, statusText: 'OK', data: cached.data, config } as AxiosResponse
        }
        throw error
      } finally {
        inFlight.delete(key)
      }
    })()

    inFlight.set(key, promise)
    return promise
  }

  return {
    wrap,
    metrics: () => ({ ...metrics }),
    clear: () => entries.clear(),
  }
}

export const httpCache = createHttpCache()

export const apiClient = axios.create({
  timeout: 15_000,
  adapter: httpCache.wrap(axios.getAdapter(axios.defaults.adapter)),
})
apiClient.interceptors.request.use((config) => {
  const token = sep10Client.token()
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`
  // W3C traceparent is attached only to Indexer-Backend requests (issue #411).
  const traceHeaders = traceHeadersFor(config.url ?? '', getActiveTrace())
  if (config.headers) Object.assign(config.headers, traceHeaders)
  return config
})
apiClient.interceptors.request.use(async (config) => {
  if (import.meta.env.DEV) await injectFault('http')
  return config
})

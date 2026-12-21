import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildRumPayload, createRumReporter, type RumPayload } from './rum'

const KEY = 'c2VjcmV0LXNlY3JldC1zZWNyZXQtc2VjcmV0LXNlY3JldA'

describe('RUM payloads and private-section keys', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    vi.restoreAllMocks()
  })

  it('never includes the URL fragment key in a reported payload', () => {
    window.history.replaceState(null, '', `/p/alice.folder#k=${KEY}`)
    const send = vi.fn<(endpoint: string, payload: RumPayload) => boolean>(() => true)
    const reporter = createRumReporter({ endpoint: 'https://rum.example/beacon', route: '/p/:folderName', send })

    reporter.report('LCP', { value: 1234.5678, rating: 'good', attribution: 'img' })

    expect(send).toHaveBeenCalledTimes(1)
    const body = JSON.stringify(send.mock.calls[0][1])
    expect(body).not.toContain(KEY)
    expect(body).not.toContain('#k=')
  })

  it('reports only the allowed fields, never the concrete path or query', () => {
    window.history.replaceState(null, '', `/p/alice.folder?ref=x#k=${KEY}`)
    const payload = buildRumPayload('/p/:folderName', 'CLS', { value: 0.1 }, window.location.origin)

    expect(Object.keys(payload).sort()).toEqual(['metric', 'origin', 'route', 'value'])
    expect(payload.route).toBe('/p/:folderName')
    expect(JSON.stringify(payload)).not.toContain('alice')
    expect(JSON.stringify(payload)).not.toContain('ref=x')
  })
})

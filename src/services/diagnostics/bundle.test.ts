import { afterEach, describe, expect, it } from 'vitest'
import { buildDiagnostics } from './bundle'

const KEY = 'c2VjcmV0LXNlY3JldC1zZWNyZXQtc2VjcmV0LXNlY3JldA'

describe('diagnostics bundle and private-section keys', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('omits the URL fragment key from the copied bundle', () => {
    window.history.replaceState(null, '', `/p/alice.folder?v=1#k=${KEY}`)
    const bundle = buildDiagnostics({ source: 'ErrorBoundary' })

    expect(bundle.app.url).not.toContain('#')
    expect(bundle.app.url).toBe(`${window.location.origin}/p/alice.folder?v=1`)
    expect(JSON.stringify(bundle)).not.toContain(KEY)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PortfolioContent } from '@/types'
import { computeRawCidV1 } from './cid'

const post = vi.hoisted(() => vi.fn())
vi.mock('@/services/http/client', () => ({ apiClient: { post } }))
const testEnv = vi.hoisted(() => ({
  apiUrl: 'http://localhost:3000',
  ipfsGatewayUrl: 'https://gw.test/ipfs',
  ipfsSubdomainGateway: '',
  ipfsDevKuboApi: '',
}))
vi.mock('@/config/env', () => ({ env: testEnv }))

const { ipfsService, serializePortfolioContent, computePortfolioCid } = await import('./ipfsService')

const content: PortfolioContent = {
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane',
  headline: '',
  bio: 'Bio',
  skills: [],
  links: [],
  sections: {},
  updated_at: '2026-11-10T00:00:00.000Z',
}

/** Minimal shape axios.isAxiosError() accepts, as returned for an HTTP error response. */
const httpError = (status: number, body: unknown) =>
  Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: body } })

describe('ipfsService.uploadPortfolioContent', () => {
  beforeEach(() => {
    post.mockReset()
  })

  it('posts JSON as multipart "file" to the backend /upload endpoint and returns the verified CID', async () => {
    const cid = await computeRawCidV1(serializePortfolioContent(content))
    post.mockResolvedValue({ data: { cid } })

    await expect(ipfsService.uploadPortfolioContent(content)).resolves.toBe(cid)
    const [path, body] = post.mock.calls[0] as [string, FormData]
    expect(path).toBe('/upload')
    const file = body.get('file') as File
    expect(file.type).toBe('application/json')
    expect(file.name).toBe('portfolio.json')
  })

  it('rejects CIDs the contract would refuse', async () => {
    post.mockResolvedValue({ data: { cid: 'bafy_not_a_cid' } })
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('the Folder contract would reject')
  })

  it('rejects a raw CID that is not the hash of the uploaded bytes', async () => {
    post.mockResolvedValue({ data: { cid: await computeRawCidV1('something else') } })
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('does not match CID')
  })

  it('explains when the backend does not accept JSON uploads yet', async () => {
    post.mockImplementation(() => Promise.reject(httpError(400, { error: 'Unsupported file type', requestId: 'r1' })))
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('needs to allow application/json')
  })

  it('reports other backend errors', async () => {
    post.mockImplementation(() => Promise.reject(httpError(502, { error: 'IPFS node unreachable' })))
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('Upload failed: IPFS node unreachable')
  })
})

describe('ipfsService.uploadPortfolioContent with VITE_IPFS_DEV_KUBO_API', () => {
  beforeEach(() => {
    post.mockReset()
    testEnv.ipfsDevKuboApi = 'http://localhost:5001'
  })
  afterEach(() => {
    testEnv.ipfsDevKuboApi = ''
    vi.unstubAllGlobals()
  })

  it('adds the JSON directly to Kubo as raw CIDv1 and skips the backend', async () => {
    const cid = await computeRawCidV1(serializePortfolioContent(content))
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ Name: 'portfolio.json', Hash: cid })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(ipfsService.uploadPortfolioContent(content)).resolves.toBe(cid)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://localhost:5001/api/v0/add?cid-version=1&raw-leaves=true')
    expect(init.method).toBe('POST')
    expect((init.body as FormData).get('file')).toBeInstanceOf(Blob)
    expect(post).not.toHaveBeenCalled()
  })

  it('rejects a Kubo CID that does not match the bytes, and reports HTTP failures', async () => {
    const wrong = await computeRawCidV1('something else')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ Hash: wrong }))))
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('does not match CID')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 500 })))
    await expect(ipfsService.uploadPortfolioContent(content)).rejects.toThrow('Direct Kubo upload failed')
  })
})

describe('ipfsService.fetchJson', () => {
  it('verifies gateway content against its CID', async () => {
    const text = '{"ok":true}'
    const cid = await computeRawCidV1(text)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text)))
    await expect(ipfsService.fetchJson(cid)).resolves.toEqual({ ok: true })
    expect(fetch).toHaveBeenCalledWith(`https://gw.test/ipfs/${cid}`)

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"tampered":true}')))
    await expect(ipfsService.fetchJson(cid)).rejects.toThrow('does not match CID')
    vi.unstubAllGlobals()
  })

  it('rejects dangerous keys and never puts them on application objects', async () => {
    const text = '{"__proto__":{"polluted":true},"ok":true}'
    const cid = await computeRawCidV1(text)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text)))
    await expect(ipfsService.fetchJson(cid)).rejects.toMatchObject({ code: 'invalid_shape' })
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    vi.unstubAllGlobals()
  })

  it('rejects documents that fail the shape guard', async () => {
    const text = '{"schema_version":1}'
    const cid = await computeRawCidV1(text)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text)))
    await expect(ipfsService.fetchJson(cid, isPortfolioContent)).rejects.toMatchObject({ code: 'invalid_shape' })
    vi.unstubAllGlobals()
  })
})

describe('safeParseJson', () => {
  it('returns null-prototype objects', () => {
    const value = safeParseJson('{"a":{"b":1}}') as Record<string, Record<string, number>>
    expect(Object.getPrototypeOf(value)).toBeNull()
    expect(Object.getPrototypeOf(value.a)).toBeNull()
    expect(value.a.b).toBe(1)
  })

  it.each(['__proto__', 'constructor', 'prototype'])('rejects the %s key', (key) => {
    expect(() => safeParseJson(`{"${key}":{}}`)).toThrow(/forbidden key/)
  })

  it('enforces maxDepth and maxKeys', () => {
    expect(() => safeParseJson('{"a":{"b":{"c":1}}}', { maxDepth: 2, maxKeys: 10 })).toThrow(/nested deeper/)
    expect(() => safeParseJson('{"a":1,"b":2}', { maxDepth: 5, maxKeys: 1 })).toThrow(/more than 1 keys/)
  })

  it('reports invalid JSON with a specific code', () => {
    expect(() => safeParseJson('{')).toThrow(expect.objectContaining({ code: 'invalid_json' }))
  })
})

describe('document guards', () => {
  it('accepts a valid portfolio and rejects a malformed one', () => {
    expect(isPortfolioContent(safeParseJson(serializePortfolioContent(content)))).toBe(true)
    expect(isPortfolioContent({ ...content, skills: 'nope' })).toBe(false)
    expect(isPortfolioContent(null)).toBe(false)
  })

  it('validates link_meta and content_format when present', () => {
    const link = { kind: 'github', url: 'https://github.com/D-Indexer', label: 'GitHub' }
    expect(isPortfolioContent({ ...content, link_meta: [link], content_format: 'markdown' })).toBe(true)
    expect(isPortfolioContent({ ...content, link_meta: [{ ...link, kind: 'myspace' }] })).toBe(false)
    expect(isPortfolioContent({ ...content, link_meta: [{ kind: 'github', url: 'x' }] })).toBe(false)
    expect(isPortfolioContent({ ...content, link_meta: 'nope' })).toBe(false)
    expect(isPortfolioContent({ ...content, content_format: 'html' })).toBe(false)
  })

  it('accepts valid template metadata and rejects a malformed one', () => {
    const metadata = {
      schema_version: 1,
      template_id: 1,
      name: 'Dev',
      description: 'd',
      target_industry: 'tech',
      fields: ['projects'],
    }
    expect(isTemplateMetadata(metadata)).toBe(true)
    expect(isTemplateMetadata({ ...metadata, fields: [1] })).toBe(false)
  })
})

describe('computePortfolioCid', () => {
  it('is equal for identical content in any key order and differs when content changes', async () => {
    const reordered = Object.fromEntries(Object.entries(content).reverse()) as unknown as PortfolioContent
    expect(await computePortfolioCid(reordered)).toBe(await computePortfolioCid(content))
    expect(await computePortfolioCid({ ...content, bio: 'Changed' })).not.toBe(await computePortfolioCid(content))
  })
})

describe('ipfsService.fetchJson limits', () => {
  const stream = (chunks: Uint8Array[], onPull?: () => void) =>
    new ReadableStream<Uint8Array>({
      pull(controller) {
        onPull?.()
        const next = chunks.shift()
        if (next) controller.enqueue(next)
        else controller.close()
      },
    })

  it('aborts early once the byte limit is exceeded without reading the whole stream', async () => {
    let pulls = 0
    const chunks = Array.from({ length: 50 }, () => new Uint8Array(1024))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream(chunks, () => (pulls += 1)))))
    await expect(ipfsService.fetchJson('bafkreiabc', { maxBytes: 4096 })).rejects.toMatchObject({ code: 'too_large' })
    expect(pulls).toBeLessThan(10)
    vi.unstubAllGlobals()
  })

  it('rejects early when Content-Length exceeds the limit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { headers: { 'content-length': '999999' } })))
    await expect(ipfsService.fetchJson('bafkreiabc', { maxBytes: 1000 })).rejects.toMatchObject({ code: 'too_large' })
    vi.unstubAllGlobals()
  })

  it('maps a hanging gateway to a timeout error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))),
    )
    await expect(ipfsService.fetchJson('bafkreiabc', { timeoutMs: 10 })).rejects.toMatchObject({ code: 'timeout' })
    vi.unstubAllGlobals()
  })
})

describe('gatewayBrowseUrl', () => {
  const v0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'

  it('falls back to the path gateway when no subdomain gateway is set', async () => {
    const { env } = await import('@/config/env')
    env.ipfsSubdomainGateway = ''
    expect(ipfsService.gatewayBrowseUrl(v0)).toBe(`https://gw.test/ipfs/${v0}`)
  })

  it('builds a DNS-safe subdomain URL, converting CIDv0 to CIDv1', async () => {
    const { env } = await import('@/config/env')
    env.ipfsSubdomainGateway = 'https://dweb.link'
    expect(ipfsService.gatewayBrowseUrl(v0)).toBe(
      'https://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi.ipfs.dweb.link/',
    )
    env.ipfsSubdomainGateway = ''
  })
})

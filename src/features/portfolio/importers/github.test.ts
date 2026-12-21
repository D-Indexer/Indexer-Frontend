import { describe, expect, it, vi } from 'vitest'
import {
  applyGithubImportSelection,
  diffGithubImport,
  GithubImportError,
  importGithubProfile,
  mergeGithubProfile,
  type GithubEditableFields,
  type GithubProfile,
} from './github'

const jsonResponse = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...init.headers },
  })

const quotaHeaders = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '41', 'x-ratelimit-reset': '1800000000' }

const user = {
  login: 'octocat',
  name: '<b>Mona</b> Lisa Octocat',
  bio: 'I love <script>alert(1)</script> code\n\nand cats',
}

const repos = [
  { name: 'small', description: 'Tiny', stargazers_count: 1, fork: false, html_url: 'https://github.com/octocat/small' },
  { name: 'forked', description: 'Not mine', stargazers_count: 999, fork: true, html_url: 'https://github.com/octocat/forked' },
  { name: 'big', description: 'Popular', stargazers_count: 50, fork: false, html_url: 'https://github.com/octocat/big' },
  { name: 'js', description: 'Bad link', stargazers_count: 5, fork: false, html_url: 'javascript:alert(1)' },
  { name: 'old', description: 'Archived', stargazers_count: 7, fork: false, archived: true, html_url: 'https://github.com/octocat/old' },
  { name: 'a', stargazers_count: 4, fork: false, html_url: 'https://github.com/octocat/a' },
]

/** Routes by path prefix; the repos route must be listed before the user route. */
const routedFetch = (routes: Record<string, () => Response>) => async (url: string) => {
  const path = url.replace('https://api.github.com', '')
  const route = Object.keys(routes).find((key) => path.startsWith(key))
  const handler = route === undefined ? undefined : routes[route]
  if (!handler) throw new Error(`unexpected ${url}`)
  return handler()
}

const happyRoutes = {
  '/users/octocat/repos': () => jsonResponse(repos, { headers: quotaHeaders }),
  '/users/octocat': () => jsonResponse(user, { headers: quotaHeaders }),
}

const current: GithubEditableFields = {
  name: 'Jane',
  bio: 'Existing bio',
  sections: { projects: 'Own project' },
}

const profile = (overrides: Partial<GithubProfile> = {}): GithubProfile => ({
  login: 'octocat',
  name: 'Mona',
  bio: '',
  repositories: [{ name: 'big', description: 'Popular', url: 'https://github.com/octocat/big', stars: 50 }],
  rateLimit: { limit: 60, remaining: 41, resetAt: null },
  ...overrides,
})

describe('GitHub importer', () => {
  it('rejects invalid usernames before any request is made', async () => {
    const fetchImpl = vi.fn()
    await expect(importGithubProfile('-bad', { fetch: fetchImpl })).rejects.toMatchObject({ code: 'invalid-login' })
    await expect(importGithubProfile('a/b', { fetch: fetchImpl })).rejects.toMatchObject({ code: 'invalid-login' })
    await expect(importGithubProfile('a'.repeat(40), { fetch: fetchImpl })).rejects.toBeInstanceOf(GithubImportError)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('maps the public profile into plain text with the most-starred safe repositories', async () => {
    const result = await importGithubProfile(' octocat ', { fetch: routedFetch(happyRoutes) })

    expect(result.login).toBe('octocat')
    expect(result.name).toBe('Mona Lisa Octocat')
    expect(result.bio).toBe('I love alert(1) code and cats')
    // Forks, archived repos and non-GitHub URLs are excluded; the rest are sorted by stars.
    expect(result.repositories.map((repo) => repo.name)).toEqual(['big', 'a', 'small'])
    expect(result.rateLimit).toMatchObject({ limit: 60, remaining: 41 })
  })

  it('sends no credentials or token with its requests', async () => {
    const fetchMock = vi.fn(async (url: string) => (url.includes('/repos?') ? jsonResponse([]) : jsonResponse(user)))
    vi.stubGlobal('fetch', fetchMock)
    try {
      await importGithubProfile('octocat')
    } finally {
      vi.unstubAllGlobals()
    }
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const [, init] of fetchMock.mock.calls as unknown as Array<[string, RequestInit | undefined]>) {
      expect(JSON.stringify(init ?? {})).not.toMatch(/authorization|token|credentials/i)
    }
  })

  it('reports exhausted rate limits with the reset time', async () => {
    const fetchImpl = routedFetch({
      '/users/octocat': () =>
        jsonResponse({ message: 'rate limit' }, { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } }),
    })
    const error = await importGithubProfile('octocat', { fetch: fetchImpl }).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(GithubImportError)
    expect(error).toMatchObject({ code: 'rate-limited', resetAt: new Date(1800000000 * 1000) })
    expect((error as Error).message).toContain('used up')
  })

  it('reports unknown users, network failures and unreadable bodies', async () => {
    const notFound = routedFetch({ '/users/octocat': () => new Response('{}', { status: 404 }) })
    await expect(importGithubProfile('octocat', { fetch: notFound })).rejects.toMatchObject({ code: 'not-found' })

    const offline = async () => {
      throw new TypeError('Failed to fetch')
    }
    await expect(importGithubProfile('octocat', { fetch: offline })).rejects.toMatchObject({ code: 'network' })

    const broken = routedFetch({ '/users/octocat': () => new Response('<html>', { status: 200 }) })
    await expect(importGithubProfile('octocat', { fetch: broken })).rejects.toMatchObject({ code: 'invalid-response' })
  })

  it('keeps current values when GitHub leaves a field empty and replaces the projects section', () => {
    const merged = mergeGithubProfile(current, profile(), ['bio', 'projects'])

    expect(merged.name).toBe('Mona')
    expect(merged.bio).toBe('Existing bio')
    expect(merged.sections.projects).toBe('big — Popular — https://github.com/octocat/big')
  })

  it('does not touch the projects section when the template has none', () => {
    const merged = mergeGithubProfile(current, profile(), ['bio'])
    expect(merged.sections).toEqual({ projects: 'Own project' })
  })

  it('applies only the selected diff fields', () => {
    const next = mergeGithubProfile(current, profile({ name: 'Mona', bio: 'New bio' }), ['projects'])
    expect(diffGithubImport(current, next).map((change) => change.field)).toEqual(['name', 'bio', 'sections.projects'])

    const applied = applyGithubImportSelection(current, next, new Set(['bio', 'sections.projects']))
    expect(applied).toEqual({
      name: 'Jane',
      bio: 'New bio',
      sections: { projects: 'big — Popular — https://github.com/octocat/big' },
    })
  })
})

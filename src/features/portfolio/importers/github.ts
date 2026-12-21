import { MAX_DISPLAY_TEXT_LENGTH, sanitizeDisplayText } from '@/utils/format'
import { isHttpUrl } from '@/utils/validation'
import { diffPortfolioContent, type FieldChange } from '../utils/diffPortfolioContent'

/**
 * Imports public profile data from the unauthenticated GitHub REST API. No token is requested or stored.
 * Pinned repositories need GraphQL, which requires auth, so the most-starred public repositories are used instead.
 * Importing reads public data only: it does not prove that the person owns the account.
 */

const API_BASE = 'https://api.github.com'
/** GitHub usernames: letters, digits and single hyphens, no leading or trailing hyphen, at most 39 characters. */
const LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/
const MAX_REPOSITORIES = 6
const MAX_NAME_LENGTH = 120
const MAX_REPOSITORY_NAME_LENGTH = 100
const MAX_REPOSITORY_DESCRIPTION_LENGTH = 200

export type GithubImportErrorCode = 'invalid-login' | 'not-found' | 'rate-limited' | 'network' | 'http' | 'invalid-response'

export class GithubImportError extends Error {
  code: GithubImportErrorCode
  /** When the rate limit resets (rate-limited only). */
  resetAt: Date | null
  constructor(message: string, code: GithubImportErrorCode, resetAt: Date | null = null) {
    super(message)
    this.name = 'GithubImportError'
    this.code = code
    this.resetAt = resetAt
  }
}

export interface GithubRateLimit {
  limit: number | null
  remaining: number | null
  resetAt: Date | null
}

export interface GithubRepository {
  name: string
  description: string
  url: string
  stars: number
}

export interface GithubProfile {
  login: string
  name: string
  bio: string
  repositories: GithubRepository[]
  /** The lower of the two responses' quotas, so the UI shows the tightest remaining budget. */
  rateLimit: GithubRateLimit
}

/** The editable fields an import can touch. */
export interface GithubEditableFields {
  name: string
  bio: string
  sections: Record<string, string>
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isAbortError = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

/** Strips HTML tags and control characters from remote text, then applies the display length cap. */
const plainText = (value: unknown, maxLength: number): string => {
  if (typeof value !== 'string') return ''
  return sanitizeDisplayText(value.replace(/<[^>]*>/g, ' '), maxLength).replace(/\s+/g, ' ').trim()
}

const isGithubUrl = (value: unknown): value is string =>
  typeof value === 'string' && isHttpUrl(value) && new URL(value).hostname === 'github.com'

const parseRateLimit = (headers: Headers): GithubRateLimit => {
  const numeric = (name: string) => {
    const raw = headers.get(name)
    if (raw === null) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  }
  const reset = numeric('x-ratelimit-reset')
  return {
    limit: numeric('x-ratelimit-limit'),
    remaining: numeric('x-ratelimit-remaining'),
    resetAt: reset === null ? null : new Date(reset * 1000),
  }
}

const getJson = async (url: string, fetchImpl: FetchLike, signal?: AbortSignal) => {
  let response: Response
  try {
    response = await fetchImpl(url, { headers: { Accept: 'application/vnd.github+json' }, signal })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new GithubImportError('Could not reach GitHub. Check your connection and try again.', 'network')
  }

  const rateLimit = parseRateLimit(response.headers)
  if (response.status === 429 || (response.status === 403 && rateLimit.remaining === 0)) {
    throw new GithubImportError(
      'GitHub’s public rate limit for this connection is used up. Try again after the reset time, or fill in the fields by hand.',
      'rate-limited',
      rateLimit.resetAt,
    )
  }
  if (response.status === 404) throw new GithubImportError('No public GitHub user has that username.', 'not-found')
  if (!response.ok) throw new GithubImportError(`GitHub responded with HTTP ${response.status}.`, 'http')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new GithubImportError('GitHub returned a response that could not be read.', 'invalid-response')
  }
  return { body, rateLimit }
}

/** Keeps the response with the smaller remaining quota, since that is the budget that runs out first. */
const tighterRateLimit = (a: GithubRateLimit, b: GithubRateLimit) =>
  a.remaining !== null && (b.remaining === null || a.remaining <= b.remaining) ? a : b

/**
 * Fetches a public GitHub profile and its most-starred non-fork, non-archived repositories.
 * Sends no credentials. Throws `GithubImportError` with a user-facing message.
 */
export const importGithubProfile = async (
  login: string,
  options: { fetch?: FetchLike; signal?: AbortSignal } = {},
): Promise<GithubProfile> => {
  const trimmed = login.trim()
  if (!LOGIN_PATTERN.test(trimmed)) {
    throw new GithubImportError('Enter a GitHub username: letters, numbers and single hyphens, up to 39 characters.', 'invalid-login')
  }
  const fetchImpl: FetchLike = options.fetch ?? ((url, init) => globalThis.fetch(url, init))
  const base = `${API_BASE}/users/${encodeURIComponent(trimmed)}`

  const user = await getJson(base, fetchImpl, options.signal)
  const repos = await getJson(`${base}/repos?type=owner&sort=updated&per_page=100`, fetchImpl, options.signal)

  if (!isRecord(user.body)) throw new GithubImportError('GitHub returned an unexpected profile.', 'invalid-response')
  const repositories = Array.isArray(repos.body)
    ? repos.body
        .filter(isRecord)
        .filter((repo) => repo.fork !== true && repo.archived !== true && isGithubUrl(repo.html_url))
        .map((repo): GithubRepository => ({
          name: plainText(repo.name, MAX_REPOSITORY_NAME_LENGTH),
          description: plainText(repo.description, MAX_REPOSITORY_DESCRIPTION_LENGTH),
          url: repo.html_url as string,
          stars: typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0,
        }))
        .filter((repo) => repo.name !== '')
        .sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name))
        .slice(0, MAX_REPOSITORIES)
    : []

  return {
    login: trimmed,
    name: plainText(user.body.name, MAX_NAME_LENGTH),
    bio: plainText(user.body.bio, MAX_DISPLAY_TEXT_LENGTH),
    repositories,
    rateLimit: tighterRateLimit(user.rateLimit, repos.rateLimit),
  }
}

const formatRepository = (repository: GithubRepository) =>
  [repository.name, repository.description, repository.url].filter(Boolean).join(' — ')

/** Maps a fetched profile into editable fields. Empty imported values are left empty, not treated as removals. */
export const mapGithubProfile = (profile: GithubProfile, sectionFields: string[]): GithubEditableFields => ({
  name: profile.name,
  bio: profile.bio,
  sections: sectionFields.includes('projects') && profile.repositories.length > 0
    ? { projects: profile.repositories.map(formatRepository).join('\n\n') }
    : {},
})

/** Overlays the imported values on the current ones. A field GitHub leaves empty keeps its current value. */
export const mergeGithubProfile = (
  current: GithubEditableFields,
  profile: GithubProfile,
  sectionFields: string[],
): GithubEditableFields => {
  const imported = mapGithubProfile(profile, sectionFields)
  return {
    name: imported.name || current.name,
    bio: imported.bio || current.bio,
    sections: { ...current.sections, ...imported.sections },
  }
}

const toDiffable = (fields: GithubEditableFields) => ({
  name: fields.name,
  headline: '',
  bio: fields.bio,
  skills: [],
  links: [],
  sections: fields.sections,
})

/** Field-by-field changes between the current and merged values, keyed as in `diffPortfolioContent` (`name`, `bio`, `sections.<key>`). */
export const diffGithubImport = (current: GithubEditableFields, next: GithubEditableFields): FieldChange[] =>
  diffPortfolioContent(toDiffable(current), toDiffable(next))

/** Applies only the selected fields (as reported by `diffGithubImport`) and keeps everything else as it is. */
export const applyGithubImportSelection = (
  current: GithubEditableFields,
  next: GithubEditableFields,
  selected: ReadonlySet<string>,
): GithubEditableFields => {
  const sections = { ...current.sections }
  for (const key of Object.keys(next.sections)) {
    if (selected.has(`sections.${key}`)) sections[key] = next.sections[key]
  }
  return {
    name: selected.has('name') ? next.name : current.name,
    bio: selected.has('bio') ? next.bio : current.bio,
    sections,
  }
}

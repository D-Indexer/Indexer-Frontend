import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui'
import {
  applyGithubImportSelection,
  diffGithubImport,
  GithubImportError,
  importGithubProfile,
  mergeGithubProfile,
  type GithubEditableFields,
  type GithubRateLimit,
} from '../importers/github'
import type { FieldChange } from '../utils/diffPortfolioContent'
import { ChangeDetail, changeLabel } from './DiffReview'

interface GithubImportProps {
  current: GithubEditableFields
  /** Template section keys; the GitHub `projects` section is only offered when the template has it. */
  sectionFields: string[]
  onApply: (next: GithubEditableFields) => void
}

interface Preview {
  changes: FieldChange[]
  next: GithubEditableFields
}

const GITHUB_NOTICE = 'This reads public GitHub data without signing in. It does not prove that you own this GitHub account.'

const quotaText = (rateLimit: GithubRateLimit) => {
  if (rateLimit.remaining === null || rateLimit.limit === null) return null
  const reset = rateLimit.resetAt
    ? `, resets at ${rateLimit.resetAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
    : ''
  return `GitHub requests left without sign-in: ${rateLimit.remaining} of ${rateLimit.limit}${reset}.`
}

/** Fetches public GitHub profile data and lets the user tick which fields to apply. */
export const GithubImport = ({ current, sectionFields, onApply }: GithubImportProps) => {
  const [login, setLogin] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [quota, setQuota] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const handleFetch = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setPreview(null)
    try {
      const profile = await importGithubProfile(login)
      const next = mergeGithubProfile(current, profile, sectionFields)
      const changes = diffGithubImport(current, next)
      setQuota(quotaText(profile.rateLimit))
      setPreview({ changes, next })
      setSelected(new Set(changes.map((change) => change.field)))
    } catch (cause) {
      setError(cause instanceof GithubImportError ? cause.message : 'The GitHub profile could not be imported.')
    } finally {
      setLoading(false)
    }
  }

  const toggle = (field: string) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(field)) next.delete(field)
      else next.add(field)
      return next
    })
  }

  const apply = () => {
    if (!preview) return
    onApply(applyGithubImportSelection(current, preview.next, selected))
    setPreview(null)
    setQuota(null)
  }

  return (
    <section className="form" aria-labelledby="github-import-title">
      <h3 id="github-import-title" className="form__title">Import from GitHub</h3>
      <p className="field__help">{GITHUB_NOTICE}</p>
      <form onSubmit={(event) => void handleFetch(event)} noValidate>
        <div className="field">
          <label htmlFor="portfolio-github-login">GitHub username</label>
          <input
            id="portfolio-github-login"
            type="text"
            value={login}
            maxLength={40}
            autoComplete="off"
            onChange={(event) => setLogin(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={loading || login.trim() === ''}>
          {loading ? 'Fetching…' : 'Fetch GitHub profile'}
        </Button>
      </form>

      {quota ? <p className="field__help" role="status">{quota}</p> : null}
      {error ? <div className="notice notice--warning" role="alert"><p>{error}</p></div> : null}

      {preview ? (
        preview.changes.length === 0 ? (
          <p role="status">Nothing new to import from this GitHub profile.</p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              apply()
            }}
          >
            <ul aria-label="GitHub import changes">
              {preview.changes.map((change) => (
                <li key={change.field}>
                  <label>
                    <input type="checkbox" checked={selected.has(change.field)} onChange={() => toggle(change.field)} />{' '}
                    {changeLabel(change.field)}
                  </label>
                  <ChangeDetail change={change} />
                </li>
              ))}
            </ul>
            <Button type="submit" disabled={selected.size === 0}>Apply selected fields</Button>{' '}
            <Button type="button" variant="secondary" onClick={() => setPreview(null)}>Discard</Button>
          </form>
        )
      ) : null}
    </section>
  )
}

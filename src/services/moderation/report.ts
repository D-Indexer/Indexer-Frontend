/**
 * "Report" action for public pages (issue #384). Posts to `VITE_MODERATION_REPORT_URL`, which is
 * implemented by the backend (cross-repo). The body contains only what the reporter entered plus
 * the CID and folder name already visible on the page: no wallet address, IP-derived data or
 * user agent is added by the client.
 *
 * Rate limiting is enforced twice: here, per browser, so an accidental double-submit or a loop
 * cannot flood the endpoint; and by the backend, which is the only limit that stops a determined
 * client. The client limit is stored in localStorage and is not a security boundary.
 */

import { DENYLIST_REASONS, type DenylistReason } from './denylist'

export const REPORT_REASONS = DENYLIST_REASONS
export type ReportReason = DenylistReason

export const REPORT_DETAILS_MAX_LENGTH = 1000
export const REPORT_LIMIT = { max: 3, windowMs: 24 * 60 * 60 * 1000 } as const
export const REPORT_STORAGE_KEY = 'folder.moderation.reports'

export interface ReportInput {
  cid: string | null
  folder: string
  reason: ReportReason
  details: string
}

export class ReportError extends Error {}

interface ReportStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

const recentReports = (storage: ReportStorage, now: number): number[] => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(REPORT_STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter((at): at is number => typeof at === 'number' && now - at < REPORT_LIMIT.windowMs)
  } catch {
    return []
  }
}

/** Number of reports this browser may still send in the current window. */
export const remainingReports = (storage: ReportStorage = localStorage, now = Date.now()): number =>
  Math.max(0, REPORT_LIMIT.max - recentReports(storage, now).length)

/**
 * Sends one report. Throws `ReportError` with a user-facing message for invalid input, the local
 * rate limit, or a non-2xx response (including the backend's 429).
 */
export const submitReport = async (
  input: ReportInput,
  endpoint: string,
  options: { fetchImpl?: typeof fetch; storage?: ReportStorage; now?: number } = {},
): Promise<void> => {
  const { fetchImpl = fetch, storage = localStorage, now = Date.now() } = options
  if (!endpoint) throw new ReportError('Reporting is not available on this site.')
  if (!(REPORT_REASONS as readonly string[]).includes(input.reason)) throw new ReportError('Choose a reason.')
  const details = input.details.trim()
  if (details.length > REPORT_DETAILS_MAX_LENGTH) {
    throw new ReportError(`Details must be ${REPORT_DETAILS_MAX_LENGTH} characters or fewer.`)
  }
  const sent = recentReports(storage, now)
  if (sent.length >= REPORT_LIMIT.max) {
    throw new ReportError('You have sent the maximum number of reports for today. Try again later.')
  }

  let response: Response
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ cid: input.cid, folder: input.folder, reason: input.reason, details }),
    })
  } catch {
    throw new ReportError('The report could not be sent. Check your connection and try again.')
  }
  if (!response.ok) {
    throw new ReportError(
      response.status === 429
        ? 'Too many reports were sent from this network. Try again later.'
        : `The report was not accepted (HTTP ${response.status}).`,
    )
  }
  try {
    storage.setItem(REPORT_STORAGE_KEY, JSON.stringify([...sent, now]))
  } catch {
    // Storage can be unavailable (private mode, quota). The report was accepted, so do not fail it.
  }
}

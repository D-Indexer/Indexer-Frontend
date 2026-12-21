import { parsePartialDate, type PartialDateParts } from './timeline'

export const formatDate = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'Unknown'
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/** Default cap for IPFS-sourced display strings. */
export const MAX_DISPLAY_TEXT_LENGTH = 500

/**
 * Bidi controls, zero-width and other invisible `Cf` characters that can reorder or hide text
 * (Trojan Source, homograph spoofing). Mirrors the Unicode `Cf` category plus the bidi embeddings.
 */
const INVISIBLE_CHARACTERS =
  /[\u00AD\u061C\u070F\u0890\u0891\u08E2\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]/g

/**
 * Makes IPFS-sourced text safe to display: NFC-normalizes, replaces bidi/zero-width/`Cf` characters
 * with a visible placeholder, collapses control whitespace and caps the length.
 */
export const sanitizeDisplayText = (value: string, maxLength = MAX_DISPLAY_TEXT_LENGTH): string => {
  const normalized = value.normalize('NFC').replace(INVISIBLE_CHARACTERS, '\uFFFD')
  const collapsed = normalized.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  if (collapsed.length <= maxLength) return collapsed
  // Avoid splitting a surrogate pair at the cut point.
  const cut = /[\uD800-\uDBFF]/.test(collapsed.charAt(maxLength - 1)) ? maxLength - 1 : maxLength
  return `${collapsed.slice(0, cut)}…`
}

/**
 * Host to show next to a link's display text: the punycode/ASCII hostname when it differs from the
 * Unicode form, so `аpple.com` (Cyrillic) can't pass for `apple.com`. Returns null when they match.
 */
export const asciiHostname = (href: string): string | null => {
  try {
    const url = new URL(href)
    const ascii = url.host
    // `url.hostname` is already punycode when the parser had to convert it; compare against the raw input.
    const rawHost = href
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
      .split(/[/?#]/)[0]
      .replace(/^[^@]*@/, '')
      .replace(/:\d+$/, '')
    return rawHost.toLowerCase() === ascii.toLowerCase() ? null : ascii
  } catch {
    return null
  }
}

/** `work_history` → `Work history`. */
export const humanizeField = (field: string) => {
  const words = field.replace(/[_-]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const PARTIAL_DATE_FORMAT: Record<PartialDateParts['precision'], Intl.DateTimeFormatOptions> = {
  year: { year: 'numeric' },
  month: { year: 'numeric', month: 'short' },
  day: { dateStyle: 'medium' },
}

/**
 * Locale-aware display of an ISO 8601 partial date (`2021` → `2021`, `2021-03` → `Mar 2021`).
 * Formatted in UTC so the calendar day never shifts with the viewer's timezone. Unparseable input is returned unchanged.
 */
export const formatPartialDate = (value: string, locale?: string): string => {
  const parts = parsePartialDate(value)
  if (!parts) return value
  const date = new Date(0)
  date.setUTCFullYear(parts.year, (parts.month ?? 1) - 1, parts.day ?? 1)
  return new Intl.DateTimeFormat(locale, { ...PARTIAL_DATE_FORMAT[parts.precision], timeZone: 'UTC' }).format(date)
}

/** `Mar 2019 – Present`. `endDate` absent renders `presentLabel`. */
export const formatDateRange = (
  startDate: string,
  endDate: string | undefined,
  { locale, presentLabel = 'Present' }: { locale?: string; presentLabel?: string } = {},
): string => {
  const end = endDate === undefined ? presentLabel : formatPartialDate(endDate, locale)
  return `${formatPartialDate(startDate, locale)} – ${end}`
}

/** `2 yrs 3 mos`, `1 yr`, `4 mos`. Digits follow `locale`; unit labels are English. */
export const formatDuration = (totalMonths: number, locale?: string): string => {
  const numbers = new Intl.NumberFormat(locale)
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12
  const parts: string[] = []
  if (years > 0) parts.push(`${numbers.format(years)} ${years === 1 ? 'yr' : 'yrs'}`)
  if (months > 0 || years === 0) parts.push(`${numbers.format(months)} ${months === 1 ? 'mo' : 'mos'}`)
  return parts.join(' ')
}

export const isRequired = (value: string) => value.trim().length > 0

export const parseDelimitedList = (value: string) => {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export const MAX_SKILLS = 20
export const MAX_SKILL_LENGTH = 50

export const normalizeSkill = (skill: string) => skill.trim().replace(/\s+/g, ' ')

export const getInvalidSkills = (skills: string[]) =>
  skills.filter((skill) => normalizeSkill(skill).length > MAX_SKILL_LENGTH).length > 0 ||
  skills.length > MAX_SKILLS

export const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export const getInvalidUrls = (values: string[]) => {
  return values.filter((value) => !isHttpUrl(value))
}

export const MAX_AVAILABILITY_MONTHS = 6
export const MAX_AVAILABILITY_NOTE_LENGTH = 140

/** Adds calendar months to a UTC date, clamping the day to the target month's last day. */
const addMonths = (date: Date, months: number): Date => {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)))
}

/** Latest `until` date allowed for an availability window, as `YYYY-MM-DD`. */
export const maxAvailabilityUntil = (now: Date): string => addMonths(now, MAX_AVAILABILITY_MONTHS).toISOString().slice(0, 10)

/** True when `until` is a valid `YYYY-MM-DD` date that has not passed at `now` (UTC day granularity). */
export const isAvailabilityCurrent = (until: string, now: Date): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return false
  const parsed = new Date(`${until}T23:59:59.999Z`)
  if (Number.isNaN(parsed.getTime())) return false
  return parsed.getTime() >= now.getTime()
}

/**
 * Mirrors the content-model rule for `availability`: a known status, an `until` date within the
 * 6-month horizon from `now`, and an optional note within the length cap. Returns an error or null.
 */
export const validateAvailability = (
  availability: { status: string; until: string; note?: string },
  now: Date,
): string | null => {
  if (!['open_to_work', 'freelance', 'not_available'].includes(availability.status)) return 'Choose an availability status.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(availability.until)) return 'Enter an end date (YYYY-MM-DD).'
  const until = new Date(`${availability.until}T00:00:00.000Z`)
  if (Number.isNaN(until.getTime())) return 'Enter a valid end date.'
  if (until.getTime() < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) {
    return 'The end date cannot be in the past.'
  }
  if (availability.until > maxAvailabilityUntil(now)) {
    return `The end date must be within ${MAX_AVAILABILITY_MONTHS} months.`
  }
  if ((availability.note ?? '').length > MAX_AVAILABILITY_NOTE_LENGTH) {
    return `Keep the note under ${MAX_AVAILABILITY_NOTE_LENGTH} characters.`
  }
  return null
}

export const FOLDER_SUFFIX = '.folder'
export const MAX_FOLDER_NAME_BYTES = 64
export const MIN_FOLDER_LABEL_LENGTH = 3

/** `jane` or `jane.folder` → `jane.folder`. */
export const toFolderName = (input: string) => {
  const trimmed = input.trim()
  return trimmed.endsWith(FOLDER_SUFFIX) ? trimmed : `${trimmed}${FOLDER_SUFFIX}`
}

/** Explicit UTF-8 byte length computation matching on-chain byte accounting. */
export const getByteLength = (str: string): number => new TextEncoder().encode(str).length

/**
 * Mirrors Indexer-Contract `require_valid_folder_name`: `<label>.folder`, at most 64 bytes (UTF-8),
 * label of 3+ `[a-z0-9-]` that does not start or end with `-`. Returns an error message or null.
 */
export const validateFolderName = (input: string): string | null => {
  const name = toFolderName(input)
  const label = name.slice(0, -FOLDER_SUFFIX.length)
  if (label.length === 0) return 'Enter a folder name.'
  if (label.length < MIN_FOLDER_LABEL_LENGTH) return `Use at least ${MIN_FOLDER_LABEL_LENGTH} characters before .folder.`
  if (getByteLength(name) > MAX_FOLDER_NAME_BYTES) return `The full name must be at most ${MAX_FOLDER_NAME_BYTES} characters including .folder.`
  if (!/^[a-z0-9-]+$/.test(label)) return 'Use only lowercase letters, digits and hyphens.'
  if (label.startsWith('-') || label.endsWith('-')) return 'The name cannot start or end with a hyphen.'
  return null
}

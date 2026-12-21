import type { EmploymentType, PartialDate, Position, Study } from '@/types'

/** How far ahead of the current month a start date may be before it is rejected. */
export const MAX_FUTURE_START_MONTHS = 3

const PARTIAL_DATE = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/

export interface PartialDateParts {
  year: number
  /** 1-12; absent for year precision. */
  month?: number
  /** 1-31; absent for year or month precision. */
  day?: number
  precision: 'year' | 'month' | 'day'
}

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Parses `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Returns null for anything else, including impossible days such as `2021-02-30`. */
export const parsePartialDate = (value: string): PartialDateParts | null => {
  const match = PARTIAL_DATE.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] ? Number(match[2]) : undefined
  const day = match[3] ? Number(match[3]) : undefined
  if (day !== undefined && month !== undefined && day > daysInMonth(year, month)) return null
  const precision = day !== undefined ? 'day' : month !== undefined ? 'month' : 'year'
  return { year, month, day, precision }
}

/** Earliest day a partial date can denote, as `YYYYMMDD`. */
const startBound = ({ year, month, day }: PartialDateParts) => year * 10000 + (month ?? 1) * 100 + (day ?? 1)

/** Latest day a partial date can denote, as `YYYYMMDD`. */
const endBound = ({ year, month, day }: PartialDateParts) => {
  const m = month ?? 12
  return year * 10000 + m * 100 + (day ?? daysInMonth(year, m))
}

const monthIndex = ({ year, month }: PartialDateParts) => year * 12 + (month ?? 1) - 1

const todayParts = (today: Date): PartialDateParts => ({
  year: today.getUTCFullYear(),
  month: today.getUTCMonth() + 1,
  day: today.getUTCDate(),
  precision: 'day',
})

export interface TimelineEntry {
  startDate: PartialDate
  endDate?: PartialDate | undefined
}

export type TimelineIssueLevel = 'error' | 'warning'

export interface TimelineIssue {
  level: TimelineIssueLevel
  message: string
}

/**
 * Validates one entry's dates: both must parse, the end must not precede the start, and the start
 * must not be more than `MAX_FUTURE_START_MONTHS` after the current month. A missing end means current.
 */
export const validateDateRange = (entry: TimelineEntry, today: Date = new Date()): TimelineIssue[] => {
  const start = parsePartialDate(entry.startDate)
  if (!start) return [{ level: 'error', message: 'Start date must be YYYY, YYYY-MM or YYYY-MM-DD.' }]

  const issues: TimelineIssue[] = []
  if (entry.endDate !== undefined) {
    const end = parsePartialDate(entry.endDate)
    if (!end) {
      issues.push({ level: 'error', message: 'End date must be YYYY, YYYY-MM or YYYY-MM-DD.' })
    } else if (startBound(start) > endBound(end)) {
      issues.push({ level: 'error', message: 'End date cannot be before the start date.' })
    }
  }

  if (monthIndex(start) > monthIndex(todayParts(today)) + MAX_FUTURE_START_MONTHS) {
    issues.push({
      level: 'error',
      message: `Start date cannot be more than ${MAX_FUTURE_START_MONTHS} months in the future.`,
    })
  }
  return issues
}

/** Inclusive count of calendar months from start to end (or to today for a current role). */
export const durationInMonths = (entry: TimelineEntry, today: Date = new Date()): number | null => {
  const start = parsePartialDate(entry.startDate)
  if (!start) return null
  const end = entry.endDate === undefined ? todayParts(today) : parsePartialDate(entry.endDate)
  if (!end) return null
  // A year-only end runs to December, matching `endBound`.
  const endMonth = end.year * 12 + (end.month ?? 12) - 1
  return Math.max(0, endMonth - monthIndex(start) + 1)
}

const isFullTime = (employmentType: EmploymentType | undefined) =>
  employmentType === undefined || employmentType === 'full-time'

/** Day-level interval for overlap checks; a current role runs until `today`. */
const interval = (entry: TimelineEntry, today: Date) => {
  const start = parsePartialDate(entry.startDate)
  if (!start) return null
  const end = entry.endDate === undefined ? todayParts(today) : parsePartialDate(entry.endDate)
  if (!end) return null
  return { from: startBound(start), to: endBound(end) }
}

/**
 * Pairs of full-time positions whose date ranges overlap. Callers surface these as warnings:
 * overlap is often legitimate (consulting, a handover month), so it never blocks publishing.
 */
export const findOverlappingPositions = (positions: Position[], today: Date = new Date()): [Position, Position][] => {
  const pairs: [Position, Position][] = []
  const candidates = positions
    .filter((position) => isFullTime(position.employmentType))
    .map((position) => ({ position, range: interval(position, today) }))
    .filter((candidate): candidate is { position: Position; range: { from: number; to: number } } => candidate.range !== null)

  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i]
      const b = candidates[j]
      if (a.range.from <= b.range.to && b.range.from <= a.range.to) pairs.push([a.position, b.position])
    }
  }
  return pairs
}

/** Validation for a whole experience list: per-entry errors plus overlap warnings. */
export const validateExperience = (positions: Position[], today: Date = new Date()): TimelineIssue[] => {
  const issues = positions.flatMap((position) => validateDateRange(position, today))
  for (const [a, b] of findOverlappingPositions(positions, today)) {
    issues.push({
      level: 'warning',
      message: `${a.title} at ${a.company} overlaps with ${b.title} at ${b.company}.`,
    })
  }
  return issues
}

export const validateEducation = (studies: Study[], today: Date = new Date()): TimelineIssue[] =>
  studies.flatMap((study) => validateDateRange(study, today))

export type TimelineOrder = 'desc' | 'asc' | 'manual'

/**
 * Orders a timeline by start date, then end date (a current role sorts first among equal starts).
 * `manual` keeps the author's array order.
 */
export const sortTimeline = <T extends TimelineEntry>(entries: T[], order: TimelineOrder = 'desc'): T[] => {
  if (order === 'manual') return [...entries]
  const direction = order === 'desc' ? -1 : 1
  const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1) * direction
  // Unparseable dates take the lowest key (so they sort last when descending); a current role ends at +Infinity.
  const startOf = (entry: TimelineEntry) => {
    const start = parsePartialDate(entry.startDate)
    return start ? startBound(start) : Number.NEGATIVE_INFINITY
  }
  const endOf = (entry: TimelineEntry) => {
    if (entry.endDate === undefined) return Number.POSITIVE_INFINITY
    const end = parsePartialDate(entry.endDate)
    return end ? endBound(end) : Number.NEGATIVE_INFINITY
  }
  return [...entries].sort((a, b) => compare(startOf(a), startOf(b)) || compare(endOf(a), endOf(b)))
}

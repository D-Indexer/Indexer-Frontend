import { describe, expect, it } from 'vitest'
import type { Position } from '@/types'
import {
  MAX_FUTURE_START_MONTHS,
  durationInMonths,
  findOverlappingPositions,
  parsePartialDate,
  sortTimeline,
  validateDateRange,
  validateExperience,
} from './timeline'

const TODAY = new Date(Date.UTC(2026, 11, 21))

const role = (overrides: Partial<Position>): Position => ({
  company: 'Acme',
  title: 'Engineer',
  startDate: '2020-01',
  ...overrides,
})

describe('parsePartialDate', () => {
  it('accepts year, year-month and full ISO dates', () => {
    expect(parsePartialDate('2021')).toEqual({ year: 2021, month: undefined, day: undefined, precision: 'year' })
    expect(parsePartialDate('2021-03')).toEqual({ year: 2021, month: 3, day: undefined, precision: 'month' })
    expect(parsePartialDate('2021-03-15')).toEqual({ year: 2021, month: 3, day: 15, precision: 'day' })
  })

  it('rejects malformed input and impossible days', () => {
    for (const value of ['21', '2021-3', '2021/03', '2021-13', '2021-00', '2021-02-30', '2021-03-32', '', 'March 2021']) {
      expect(parsePartialDate(value), value).toBeNull()
    }
    expect(parsePartialDate('2024-02-29')).not.toBeNull()
  })
})

describe('validateDateRange', () => {
  it('reports a malformed start or end date', () => {
    expect(validateDateRange({ startDate: 'soon' }, TODAY)).toEqual([
      expect.objectContaining({ level: 'error', message: expect.stringContaining('Start date') }),
    ])
    expect(validateDateRange({ startDate: '2020', endDate: '2021-02-30' }, TODAY)).toEqual([
      expect.objectContaining({ level: 'error', message: expect.stringContaining('End date') }),
    ])
  })

  it('rejects an end before the start, comparing at the coarsest shared precision', () => {
    expect(validateDateRange({ startDate: '2021', endDate: '2020-12' }, TODAY)).toHaveLength(1)
    expect(validateDateRange({ startDate: '2021-03', endDate: '2021-03' }, TODAY)).toEqual([])
    expect(validateDateRange({ startDate: '2021-03-15', endDate: '2021-03-10' }, TODAY)).toHaveLength(1)
    expect(validateDateRange({ startDate: '2021', endDate: '2021' }, TODAY)).toEqual([])
  })

  it('treats a missing end as current', () => {
    expect(validateDateRange({ startDate: '2026-12' }, TODAY)).toEqual([])
  })

  it('allows a future start only within the configured window', () => {
    expect(validateDateRange({ startDate: '2027-03' }, TODAY)).toEqual([])
    expect(MAX_FUTURE_START_MONTHS).toBe(3)
    expect(validateDateRange({ startDate: '2027-04' }, TODAY)).toEqual([
      expect.objectContaining({ level: 'error', message: expect.stringContaining('future') }),
    ])
  })
})

describe('durationInMonths', () => {
  it('counts calendar months inclusively and runs current roles to today', () => {
    expect(durationInMonths({ startDate: '2021-03', endDate: '2021-03' }, TODAY)).toBe(1)
    expect(durationInMonths({ startDate: '2019', endDate: '2021' }, TODAY)).toBe(36)
    expect(durationInMonths({ startDate: '2024-10' }, TODAY)).toBe(27)
  })

  it('returns null when a date cannot be parsed', () => {
    expect(durationInMonths({ startDate: 'nope' }, TODAY)).toBeNull()
  })
})

describe('findOverlappingPositions', () => {
  it('pairs full-time roles whose ranges overlap', () => {
    const a = role({ company: 'A', startDate: '2018-01', endDate: '2020-06' })
    const b = role({ company: 'B', startDate: '2020-03', endDate: '2021-01' })
    const c = role({ company: 'C', startDate: '2022-01', endDate: '2023-01' })
    expect(findOverlappingPositions([a, b, c], TODAY)).toEqual([[a, b]])
  })

  it('ignores part-time and contract roles', () => {
    const fullTime = role({ company: 'A', startDate: '2018-01', endDate: '2020-06' })
    const partTime = role({ company: 'B', startDate: '2019-01', endDate: '2019-12', employmentType: 'part-time' })
    expect(findOverlappingPositions([fullTime, partTime], TODAY)).toEqual([])
  })

  it('treats a current role as running until today', () => {
    const past = role({ company: 'A', startDate: '2015-01', endDate: '2016-01' })
    const current = role({ company: 'B', startDate: '2025-06' })
    expect(findOverlappingPositions([past, current], TODAY)).toEqual([])
  })
})

describe('validateExperience', () => {
  it('returns overlap as a warning, not an error', () => {
    const issues = validateExperience([
      role({ company: 'A', startDate: '2018-01', endDate: '2020-06' }),
      role({ company: 'B', startDate: '2020-03', endDate: '2021-01' }),
    ], TODAY)
    expect(issues).toEqual([
      { level: 'warning', message: 'Engineer at A overlaps with Engineer at B.' },
    ])
  })
})

describe('sortTimeline', () => {
  const entries = [
    { startDate: '2015', endDate: '2016' },
    { startDate: '2020-02', endDate: '2021-01' },
    { startDate: '2020-02' },
    { startDate: '2018-05', endDate: '2019-01' },
  ]

  it('sorts newest first by default, with a current role ahead of an equal start', () => {
    expect(sortTimeline(entries).map((entry) => entry.startDate)).toEqual(['2020-02', '2020-02', '2018-05', '2015'])
    expect(sortTimeline(entries)[0].endDate).toBeUndefined()
  })

  it('supports ascending and manual order', () => {
    expect(sortTimeline(entries, 'asc').map((entry) => entry.startDate)).toEqual(['2015', '2018-05', '2020-02', '2020-02'])
    expect(sortTimeline(entries, 'manual')).toEqual(entries)
    expect(sortTimeline(entries, 'manual')).not.toBe(entries)
  })
})

import { describe, expect, it } from 'vitest'
import { formatDateRange, formatDuration, formatPartialDate } from './format'

describe('formatPartialDate', () => {
  it('renders each precision with its own granularity', () => {
    expect(formatPartialDate('2021', 'en-US')).toBe('2021')
    expect(formatPartialDate('2021-03', 'en-US')).toBe('Mar 2021')
    expect(formatPartialDate('2021-03-15', 'en-US')).toBe('Mar 15, 2021')
  })

  it('follows the requested locale', () => {
    expect(formatPartialDate('2021-03', 'de-DE')).toMatch(/2021/)
    expect(formatPartialDate('2021-03', 'de-DE')).not.toBe(formatPartialDate('2021-03', 'en-US'))
  })

  it('returns unparseable input unchanged', () => {
    expect(formatPartialDate('next spring', 'en-US')).toBe('next spring')
  })

  it('keeps the calendar day stable for a bare date', () => {
    // Formatted in UTC, so the day never slips to the previous one in western timezones.
    expect(formatPartialDate('2021-01-01', 'en-US')).toBe('Jan 1, 2021')
  })

  it('treats an impossible day as unparseable', () => {
    expect(formatPartialDate('2021-02-30', 'en-US')).toBe('2021-02-30')
  })
})

describe('formatDateRange', () => {
  it('renders a closed range with an en dash', () => {
    expect(formatDateRange('2019', '2021-06', { locale: 'en-US' })).toBe('2019 – Jun 2021')
  })

  it('renders an open range with the present label', () => {
    expect(formatDateRange('2019-03', undefined, { locale: 'en-US' })).toBe('Mar 2019 – Present')
    expect(formatDateRange('2019-03', undefined, { locale: 'en-US', presentLabel: 'Current' })).toBe('Mar 2019 – Current')
  })
})

describe('formatDuration', () => {
  it('uses years and months with singular and plural labels', () => {
    expect(formatDuration(27, 'en-US')).toBe('2 yrs 3 mos')
    expect(formatDuration(12, 'en-US')).toBe('1 yr')
    expect(formatDuration(13, 'en-US')).toBe('1 yr 1 mo')
    expect(formatDuration(4, 'en-US')).toBe('4 mos')
    expect(formatDuration(1, 'en-US')).toBe('1 mo')
  })

  it('localises digits while keeping English unit labels', () => {
    expect(formatDuration(27, 'ar-EG')).toBe('٢ yrs ٣ mos')
  })
})

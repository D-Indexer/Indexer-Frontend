import { describe, expect, it } from 'vitest'
import { parseNames } from './names'

describe('parseNames', () => {
  it('reads one name per line and normalizes to <label>.folder', () => {
    expect(parseNames('jane\nbob.folder\n')).toEqual([
      { input: 'jane', folder: 'jane.folder', error: null },
      { input: 'bob.folder', folder: 'bob.folder', error: null },
    ])
  })

  it('reads only the first column of a CSV and skips a header row', () => {
    const csv = 'Folder Name,Role\r\njane.folder,Engineer\r\nbob,Designer\r\n'
    expect(parseNames(csv).map((entry) => entry.folder)).toEqual(['jane.folder', 'bob.folder'])
  })

  it('honours a quoted first cell', () => {
    expect(parseNames('"jo,ann",x\n')[0]?.input).toBe('jo,ann')
  })

  it('drops duplicates and blank lines', () => {
    expect(parseNames('jane\n\nJANE\njane.folder\n').map((entry) => entry.folder)).toEqual(['jane.folder'])
  })

  it('keeps invalid names with the reason instead of dropping them', () => {
    const [entry] = parseNames('-bad')
    expect(entry?.folder).toBe('-bad.folder')
    expect(entry?.error).toMatch(/hyphen/)
  })

  it('strips a byte order mark', () => {
    expect(parseNames('﻿jane\n')[0]?.folder).toBe('jane.folder')
  })
})

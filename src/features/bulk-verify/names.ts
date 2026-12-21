import { toFolderName, validateFolderName } from '@/utils/validation'

/** Upper bound on names in one run; the rate budget makes larger runs slow rather than unsafe. */
export const MAX_BULK_NAMES = 1000

/** First-row cells that mark a header rather than a folder name. */
const HEADER_CELLS = new Set(['name', 'folder', 'folder name', 'foldername'])

export interface RejectedName {
  /** 1-based line number in the pasted text or CSV file. */
  line: number
  input: string
  reason: string
}

export interface ParsedNameList {
  /** Normalised `<label>.folder` names, deduplicated, in input order. */
  names: string[]
  rejected: RejectedName[]
  duplicates: number
  /** Valid names dropped because the list exceeds `MAX_BULK_NAMES`. */
  overLimit: number
}

/** Splits one CSV line into cells, honouring double-quoted fields and `""` escapes. */
export const splitCsvLine = (line: string): string[] => {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      cells.push(cell)
      cell = ''
    } else {
      cell += char
    }
  }
  cells.push(cell)
  return cells
}

/**
 * Parses pasted names or a CSV file (the first column is used). Runs entirely in the browser;
 * nothing is uploaded. A leading header row such as `name` is skipped.
 */
export const parseNameList = (text: string): ParsedNameList => {
  const names: string[] = []
  const rejected: RejectedName[] = []
  const seen = new Set<string>()
  let duplicates = 0
  let overLimit = 0
  let firstRowSeen = false

  text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((line, index) => {
      const input = splitCsvLine(line)[0]?.trim() ?? ''
      if (!input) return
      if (!firstRowSeen) {
        firstRowSeen = true
        if (HEADER_CELLS.has(input.toLowerCase())) return
      }
      const name = toFolderName(input)
      const reason = validateFolderName(name)
      if (reason) {
        rejected.push({ line: index + 1, input, reason })
        return
      }
      if (seen.has(name)) {
        duplicates += 1
        return
      }
      seen.add(name)
      if (names.length >= MAX_BULK_NAMES) {
        overLimit += 1
        return
      }
      names.push(name)
    })

  return { names, rejected, duplicates, overLimit }
}

import type { PortfolioContent } from '@/types'
import type { ExportProvenance } from './types'

const CRLF = '\r\n'
/** RFC 6350 §3.2: content lines SHOULD NOT exceed 75 octets, excluding the line break. */
const MAX_LINE_OCTETS = 75

const octetLength = (value: string): number => new TextEncoder().encode(value).length

/** RFC 6350 §3.4: escapes backslash, comma, semicolon and newlines in text values. */
export const escapeVCardText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')

/**
 * RFC 6350 §3.2 folding: a line is split with CRLF followed by one space. Splits happen between
 * code points so multi-byte UTF-8 characters are never cut in half.
 */
export const foldVCardLine = (line: string): string => {
  const chunks: string[] = []
  let chunk = ''
  let chunkOctets = 0
  let limit = MAX_LINE_OCTETS
  for (const char of line) {
    const size = octetLength(char)
    if (chunkOctets + size > limit) {
      chunks.push(chunk)
      chunk = ''
      chunkOctets = 0
      // Continuation lines start with the folding space, which counts toward the 75-octet limit.
      limit = MAX_LINE_OCTETS - 1
    }
    chunk += char
    chunkOctets += size
  }
  chunks.push(chunk)
  return chunks.join(`${CRLF} `)
}

/** URI-valued properties (URL, SOURCE) are not text lists, so only line breaks are removed. */
const uriValue = (value: string): string => value.replace(/[\r\n]+/g, '').trim()

/**
 * Builds a vCard 4.0 (RFC 6350) contact for the portfolio owner. `NOTE` carries the bio and the CID,
 * and `SOURCE` links to the verification page when provenance is known.
 */
export const toVCard = (content: PortfolioContent, provenance?: ExportProvenance): string => {
  const name = content.name.trim() || content.folder
  const lines = ['BEGIN:VCARD', 'VERSION:4.0', `FN:${escapeVCardText(name)}`]
  if (content.headline) lines.push(`TITLE:${escapeVCardText(content.headline)}`)
  if (content.bio) lines.push(`NOTE:${escapeVCardText(content.bio)}`)
  if (content.skills.length > 0) lines.push(`CATEGORIES:${content.skills.map(escapeVCardText).join(',')}`)
  for (const link of content.links) {
    const url = uriValue(link)
    if (url) lines.push(`URL:${url}`)
  }
  if (provenance) {
    lines.push(`NOTE:${escapeVCardText(`Portfolio IPFS CID: ${provenance.cid}`)}`)
    lines.push(`SOURCE:${uriValue(provenance.verificationUrl)}`)
  }
  lines.push('END:VCARD')
  return `${lines.map(foldVCardLine).join(CRLF)}${CRLF}`
}

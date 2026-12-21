/** A UTF-16 surrogate code unit that is not part of a valid high/low pair (not well-formed Unicode). */
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/

const assertWellFormed = (text: string): string => {
  if (LONE_SURROGATE_RE.test(text)) throw new TypeError('JCS input must be well-formed UTF-16 (lone surrogate).')
  return text
}

/**
 * RFC 8785 JSON Canonicalization Scheme (JCS): object keys sorted by UTF-16 code units, ECMAScript
 * number and string serialisation (what `JSON.stringify` emits for primitives), no whitespace.
 * Strings and keys must be well-formed UTF-16; lone surrogates are rejected rather than escaped.
 */
export const canonicalizeJson = (value: unknown): string => {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false'
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('JCS cannot serialise NaN or Infinity.')
      return JSON.stringify(Object.is(value, -0) ? 0 : value)
    case 'string':
      return JSON.stringify(assertWellFormed(value))
    case 'object': {
      if (Array.isArray(value)) {
        // Array.from (not map) so sparse holes serialise as null instead of leaving an empty slot.
        return `[${Array.from(value, (item) => (item === undefined ? 'null' : canonicalizeJson(item))).join(',')}]`
      }
      const record = value as Record<string, unknown>
      const members = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
        .map((key) => `${JSON.stringify(assertWellFormed(key))}:${canonicalizeJson(record[key])}`)
      return `{${members.join(',')}}`
    }
    default:
      throw new TypeError(`JCS cannot serialise values of type ${typeof value}.`)
  }
}

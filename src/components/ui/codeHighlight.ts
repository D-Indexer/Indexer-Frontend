import { codeFamily, type CodeFamily } from './codeLanguages'

/**
 * Dependency-free tokenizer for a curated set of languages. It lives in its own module so it is only
 * fetched (dynamic import from CodeBlock) when a document contains a supported fenced code block.
 */

export type CodeTokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number'

export interface CodeToken {
  kind: CodeTokenKind
  text: string
}

interface Grammar {
  comment?: RegExp
  keywords: Set<string>
}

const JS_KEYWORDS = new Set(
  'as async await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of private protected public readonly return super switch this throw true try type typeof undefined var void while yield'.split(' '),
)
const BASH_KEYWORDS = new Set('case do done echo elif else esac export fi for function if in local return then while'.split(' '))
const JSON_KEYWORDS = new Set(['true', 'false', 'null'])

const STRING = /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?/
const NUMBER = /\d+(?:\.\d+)?/
const WORD = /[A-Za-z_$][\w$]*/

const GRAMMARS: Record<CodeFamily, Grammar> = {
  js: { comment: /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/, keywords: JS_KEYWORDS },
  json: { keywords: JSON_KEYWORDS },
  bash: { comment: /#[^\n]*/, keywords: BASH_KEYWORDS },
}

const patternFor = (grammar: Grammar) => new RegExp([grammar.comment?.source, STRING.source, NUMBER.source, WORD.source].filter(Boolean).join('|'), 'g')

/** Only comment, string, number and word matches are produced, so the first character decides the kind. */
const classify = (text: string, grammar: Grammar): CodeTokenKind => {
  const first = text[0]
  if (first === '/' || first === '#') return 'comment'
  if (first === '"' || first === "'" || first === '`') return 'string'
  if (first >= '0' && first <= '9') return 'number'
  return grammar.keywords.has(text) ? 'keyword' : 'plain'
}

/** Splits code into tokens for a supported language. Returns null for unsupported languages. */
export const tokenizeCode = (code: string, language: string): CodeToken[] | null => {
  const family = codeFamily(language)
  if (!family) return null
  const grammar = GRAMMARS[family]
  const tokens: CodeToken[] = []
  const push = (kind: CodeTokenKind, text: string) => {
    const last = tokens[tokens.length - 1]
    if (last && last.kind === kind) last.text += text
    else tokens.push({ kind, text })
  }

  let cursor = 0
  for (const match of code.matchAll(patternFor(grammar))) {
    const start = match.index ?? 0
    if (start > cursor) push('plain', code.slice(cursor, start))
    push(classify(match[0], grammar), match[0])
    cursor = start + match[0].length
  }
  if (cursor < code.length) push('plain', code.slice(cursor))
  return tokens
}

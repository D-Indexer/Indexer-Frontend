/**
 * Tokenizer for fenced code blocks. Loaded with a dynamic import from `CodeBlock`, so this module and
 * its grammar tables are only fetched once a document with a supported code block is rendered.
 * Output is plain data (`kind` + `text`); React turns it into elements, so no HTML is ever produced.
 */
import type { LanguageId } from './codeLanguage'

export type TokenKind = 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'variable'

export interface CodeToken {
  kind: TokenKind
  text: string
}

type Rule = readonly [Exclude<TokenKind, 'plain'>, RegExp]

const KEYWORDS_JS =
  /\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|interface|type|enum|implements|public|private|protected|readonly|as|null|undefined|true|false|this|super|yield)\b/y

const GRAMMARS: Record<LanguageId, readonly Rule[]> = {
  javascript: [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
    ['string', /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?/y],
    ['keyword', KEYWORDS_JS],
    ['number', /(?<![\w$])\d[\d_]*(?:\.\d+)?/y],
  ],
  json: [
    ['string', /"(?:\\.|[^"\\\n])*"?/y],
    ['keyword', /\b(?:true|false|null)\b/y],
    ['number', /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y],
  ],
  bash: [
    ['comment', /#[^\n]*/y],
    ['string', /"(?:\\.|[^"\\\n])*"?|'[^'\n]*'?/y],
    ['variable', /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|\d)/y],
    ['keyword', /\b(?:if|then|else|elif|fi|for|while|do|done|case|esac|function|return|export|local|in)\b/y],
  ],
  css: [
    ['comment', /\/\*[\s\S]*?(?:\*\/|$)/y],
    ['string', /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/y],
    ['number', /(?<![\w.-])(?:#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|deg)?)/y],
  ],
  python: [
    ['comment', /#[^\n]*/y],
    ['string', /"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/y],
    ['keyword', /\b(?:def|class|return|if|elif|else|for|while|import|from|as|with|try|except|finally|raise|pass|lambda|None|True|False|and|or|not|in|is|yield|async|await|break|continue)\b/y],
    ['number', /(?<![\w.])\d[\d_]*(?:\.\d+)?/y],
  ],
}

/**
 * Splits `code` into tokens with a sticky regex per rule, tried at each position in order.
 * Unmatched characters become `plain` tokens, adjacent plain text is merged.
 */
export const tokenize = (code: string, language: LanguageId): CodeToken[] => {
  const rules = GRAMMARS[language]
  const tokens: CodeToken[] = []
  const pushPlain = (text: string) => {
    const last = tokens[tokens.length - 1]
    if (last?.kind === 'plain') last.text += text
    else tokens.push({ kind: 'plain', text })
  }

  let position = 0
  while (position < code.length) {
    let matched: CodeToken | null = null
    for (const [kind, pattern] of rules) {
      pattern.lastIndex = position
      const match = pattern.exec(code)
      if (match && match[0].length > 0) {
        matched = { kind, text: match[0] }
        break
      }
    }
    if (matched) {
      tokens.push(matched)
      position += matched.text.length
    } else {
      pushPlain(code[position] ?? '')
      position += 1
    }
  }
  return tokens
}

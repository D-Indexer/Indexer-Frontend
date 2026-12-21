import { Fragment, useEffect, useState } from 'react'
import type { CodeToken } from './codeHighlight'
import { codeFamily } from './codeLanguages'

/** Code longer than this renders as plain text so highlighting cost stays bounded. */
export const MAX_HIGHLIGHTED_CHARS = 4_000
/** Highlighted blocks per document; blocks past this limit render as plain text. */
export const MAX_HIGHLIGHTED_BLOCKS = 20

/** True when a fenced block is in a supported language and within the size cap. */
export const canHighlight = (code: string, language: string | null | undefined) => codeFamily(language) !== null && code.length <= MAX_HIGHLIGHTED_CHARS

/**
 * Fenced code block with a language label and copy button. Tokens are rendered as React spans; the
 * tokenizer chunk is imported only when `highlight` is set, so plain documents never download it.
 */
export const CodeBlock = ({ code, language, highlight }: { code: string; language?: string; highlight: boolean }) => {
  const [tokens, setTokens] = useState<CodeToken[] | null>(null)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    if (!highlight || !language) return undefined
    let active = true
    import('./codeHighlight')
      .then(({ tokenizeCode }) => {
        const result = tokenizeCode(code, language)
        if (active) setTokens(result)
      })
      .catch(() => undefined) // The plain text stays readable if the chunk fails to load.
    return () => {
      active = false
    }
  }, [code, language, highlight])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setAnnouncement('Code copied')
    } catch {
      setAnnouncement('Copy failed')
    }
  }

  return (
    <div className="code-block">
      <div className="code-block__bar">
        <span>{language}</span>
        <button type="button" className="code-block__copy" onClick={copy}>
          Copy
        </button>
        <span className="sr-only" role="status">
          {announcement}
        </span>
      </div>
      <pre>
        <code>
          {tokens
            ? tokens.map((token, index) =>
                token.kind === 'plain' ? (
                  <Fragment key={index}>{token.text}</Fragment>
                ) : (
                  <span key={index} className={`code-token code-token--${token.kind}`}>
                    {token.text}
                  </span>
                ),
              )
            : code}
        </code>
      </pre>
    </div>
  )
}

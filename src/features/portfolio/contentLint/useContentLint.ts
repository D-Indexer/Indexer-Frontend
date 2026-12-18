import { useEffect, useState } from 'react'
import { lintMarkdown, type LintHint } from './index'

const DEBOUNCE_MS = 300

/** Debounced accessibility lint for editor content. Never blocks typing or publishing. */
export const useContentLint = (source: string, delay = DEBOUNCE_MS): LintHint[] => {
  const [hints, setHints] = useState<LintHint[]>([])

  useEffect(() => {
    const timer = setTimeout(() => setHints(lintMarkdown(source)), delay)
    return () => clearTimeout(timer)
  }, [source, delay])

  return hints
}

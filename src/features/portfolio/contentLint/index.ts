import { fromMarkdown } from 'mdast-util-from-markdown'
import { lintMarkdownAst, type LintHint } from './rules'

export { lintMarkdownAst }
export type { LintHint, LintRuleId } from './rules'
export { ContentLintHints } from './ContentLintHints'
export { useContentLint } from './useContentLint'

/** Parses Markdown source and returns accessibility hints. Safe to call on every keystroke. */
export const lintMarkdown = (source: string): LintHint[] => {
  if (!source.trim()) return []
  try {
    return lintMarkdownAst(fromMarkdown(source))
  } catch {
    return []
  }
}

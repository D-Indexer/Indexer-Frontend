import type { Root, RootContent, PhrasingContent } from 'mdast'

export type LintRuleId =
  | 'link-text'
  | 'heading-skip'
  | 'all-caps'
  | 'emoji-overuse'
  | 'long-paragraph'
  | 'bare-url'

export interface LintHint {
  ruleId: LintRuleId
  message: string
  /** 1-based line in the source, when the node carries a position. */
  line?: number
}

const NON_DESCRIPTIVE_LINK_TEXT = new Set([
  'click here',
  'here',
  'link',
  'this',
  'this link',
  'read more',
  'more',
  'learn more',
  'click',
  'click me',
  'details',
  'see here',
])

const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu
const BARE_URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>()]+/gi
const ALL_CAPS_RUN = /\b[A-Z]{4,}(?:\s+[A-Z]{2,})*\b/g
const MAX_PARAGRAPH_CHARS = 600
const MAX_EMOJI_PER_PARAGRAPH = 3

const textOf = (nodes: Array<RootContent | PhrasingContent>): string =>
  nodes
    .map((node) => {
      if ('value' in node && typeof node.value === 'string') return node.value
      if ('children' in node) return textOf(node.children as Array<RootContent | PhrasingContent>)
      return ''
    })
    .join('')

const lineOf = (node: { position?: { start: { line: number } } }): number | undefined => node.position?.start.line

const walk = (nodes: Array<RootContent | PhrasingContent>, visit: (node: RootContent | PhrasingContent) => void): void => {
  for (const node of nodes) {
    visit(node)
    if ('children' in node) walk(node.children as Array<RootContent | PhrasingContent>, visit)
  }
}

/** Runs the accessibility lint rules over a Markdown AST. Never throws on malformed input. */
export const lintMarkdownAst = (tree: Root): LintHint[] => {
  const hints: LintHint[] = []
  let previousHeadingDepth = 0

  walk(tree.children, (node) => {
    if (node.type === 'link') {
      const label = textOf(node.children).trim().toLowerCase()
      if (NON_DESCRIPTIVE_LINK_TEXT.has(label)) {
        hints.push({
          ruleId: 'link-text',
          message: `Link text “${textOf(node.children).trim()}” is not descriptive. Describe where the link goes.`,
          line: lineOf(node),
        })
      }
      return
    }

    if (node.type === 'heading') {
      if (previousHeadingDepth > 0 && node.depth > previousHeadingDepth + 1) {
        hints.push({
          ruleId: 'heading-skip',
          message: `Heading jumps from level ${previousHeadingDepth} to ${node.depth}. Use the next level down.`,
          line: lineOf(node),
        })
      }
      previousHeadingDepth = node.depth
      return
    }

    if (node.type === 'paragraph') {
      const text = textOf(node.children)
      if (text.length > MAX_PARAGRAPH_CHARS) {
        hints.push({
          ruleId: 'long-paragraph',
          message: `Paragraph is ${text.length} characters. Split it into shorter paragraphs.`,
          line: lineOf(node),
        })
      }
      const emojiCount = (text.match(EMOJI_PATTERN) ?? []).length
      if (emojiCount > MAX_EMOJI_PER_PARAGRAPH) {
        hints.push({
          ruleId: 'emoji-overuse',
          message: `Paragraph uses ${emojiCount} emoji. Keep it to ${MAX_EMOJI_PER_PARAGRAPH} or fewer.`,
          line: lineOf(node),
        })
      }
      const caps = text.match(ALL_CAPS_RUN)
      if (caps) {
        hints.push({
          ruleId: 'all-caps',
          message: `Long all-caps run “${caps[0]}”. Use sentence case instead.`,
          line: lineOf(node),
        })
      }
      const bareUrls = text.match(BARE_URL_PATTERN)
      if (bareUrls) {
        hints.push({
          ruleId: 'bare-url',
          message: `Bare URL “${bareUrls[0]}”. Use a Markdown link with descriptive text.`,
          line: lineOf(node),
        })
      }
    }
  })

  return hints
}

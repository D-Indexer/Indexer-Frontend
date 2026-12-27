/** Languages the built-in highlighter understands. Anything else renders as plain text. */
export type LanguageId = 'javascript' | 'json' | 'bash' | 'css' | 'python'

const ALIASES = new Map<string, LanguageId>([
  ['js', 'javascript'],
  ['javascript', 'javascript'],
  ['jsx', 'javascript'],
  ['ts', 'javascript'],
  ['typescript', 'javascript'],
  ['tsx', 'javascript'],
  ['json', 'json'],
  ['sh', 'bash'],
  ['shell', 'bash'],
  ['bash', 'bash'],
  ['zsh', 'bash'],
  ['css', 'css'],
  ['py', 'python'],
  ['python', 'python'],
])

/** Size caps: blocks beyond them render as plain text, and only the first blocks in a document are eligible. */
export const CODE_LIMITS = {
  maxChars: 10_000,
  maxLines: 300,
  maxHighlightedBlocks: 20,
} as const

/** First word of a fence info string (`ts title="x"` → `ts`). */
export const languageLabel = (info: string): string => info.trim().split(/\s+/, 1)[0] ?? ''

/** Maps a fence info string to a supported language, or null when the block should stay plain. */
export const resolveLanguage = (info: string): LanguageId | null => ALIASES.get(languageLabel(info).toLowerCase()) ?? null

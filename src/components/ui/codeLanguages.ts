/** Grammar families the in-house code highlighter supports. */
export type CodeFamily = 'js' | 'json' | 'bash'

/** Fence info strings mapped to a grammar family. A Map avoids prototype keys such as `constructor`. */
const FAMILIES = new Map<string, CodeFamily>([
  ['js', 'js'],
  ['javascript', 'js'],
  ['jsx', 'js'],
  ['ts', 'js'],
  ['typescript', 'js'],
  ['tsx', 'js'],
  ['json', 'json'],
  ['bash', 'bash'],
  ['sh', 'bash'],
  ['shell', 'bash'],
])

/** Returns the grammar family for a fence language, or null when the block stays plain text. */
export const codeFamily = (language: string | null | undefined): CodeFamily | null => (language ? (FAMILIES.get(language.toLowerCase()) ?? null) : null)

import type { ErrorDefinition } from '@/services/errors/catalog'

export interface HelpErrorEntry extends ErrorDefinition {
  slug: string
  body?: string
}

export interface HelpConceptEntry {
  slug: string
  title: string
  body: string
}

export interface HelpIndex {
  generatedBy: string
  errors: HelpErrorEntry[]
  concepts: HelpConceptEntry[]
}

export interface HelpArticle {
  slug: string
  title: string
  body: string
  kind: 'error' | 'concept'
  code?: string
  category?: string
}

let indexPromise: Promise<HelpIndex> | null = null

/** Lazily loads the build-time generated help index; the promise is cached for offline reuse. */
export const loadHelpIndex = (): Promise<HelpIndex> => {
  if (!indexPromise) {
    indexPromise = import('@/data/helpIndex.json').then((module) => {
      const loaded = (module as { default?: HelpIndex }).default ?? (module as unknown as HelpIndex)
      return loaded
    })
  }
  return indexPromise
}

export const toHelpArticles = (index: HelpIndex): HelpArticle[] => [
  ...index.errors.map((entry) => ({
    slug: entry.slug,
    title: `${entry.code} — ${entry.name}`,
    body: entry.body ?? `## ${entry.name}\n\n${entry.message}\n\n**What to do:** ${entry.actionableStep}`,
    kind: 'error' as const,
    code: entry.code,
    category: entry.category,
  })),
  ...index.concepts.map((entry) => ({
    slug: entry.slug,
    title: entry.title,
    body: entry.body,
    kind: 'concept' as const,
  })),
]

export const searchHelpArticles = (articles: HelpArticle[], query: string): HelpArticle[] => {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return articles
  return articles.filter((article) => {
    const haystack = `${article.title} ${article.code ?? ''} ${article.category ?? ''} ${article.body}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

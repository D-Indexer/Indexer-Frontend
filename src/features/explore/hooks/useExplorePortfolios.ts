import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { folderData, toApiError } from '@/services'
import type { ApiError, ExploreFilters, ExplorePortfolio } from '@/types'

export const EXPLORE_PAGE_SIZE = 12

const readFilters = (params: URLSearchParams): ExploreFilters => {
  const q = params.get('q')?.trim()
  const template = params.get('template')
  const skill = params.get('skill')?.trim()
  const templateId = template !== null && template !== '' ? Number(template) : NaN
  return {
    ...(q ? { q } : {}),
    ...(Number.isInteger(templateId) ? { template: templateId } : {}),
    ...(skill ? { skill } : {}),
  }
}

/**
 * Cursor-paginated list. The `cursor` query parameter holds the cursor of the most recently loaded page,
 * so reloading or sharing the URL resumes from there. Pages are appended, never infinite-scrolled.
 * Filters (`q`, `template`, `skill`) live in the URL too; changing one resets the cursor and cancels
 * any in-flight request so stale responses never overwrite newer ones.
 */
export const useExplorePortfolios = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const startCursor = useRef(searchParams.get('cursor'))
  const requestId = useRef(0)
  const [items, setItems] = useState<ExplorePortfolio[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | null>(null)
  const nextRef = useRef<string | null>(null)

  const q = searchParams.get('q') ?? ''
  const template = searchParams.get('template') ?? ''
  const skill = searchParams.get('skill') ?? ''
  const filters = useMemo(() => readFilters(searchParams), [searchParams])

  const load = useCallback(
    async (cursor: string | null, append: boolean, activeFilters: ExploreFilters) => {
      const id = ++requestId.current
      setLoading(true)
      setError(null)
      try {
        const page = await folderData.listPortfolios(cursor, EXPLORE_PAGE_SIZE, activeFilters)
        if (id !== requestId.current) return
        setItems((current) => (append ? [...current, ...page.items] : page.items))
        nextRef.current = page.nextCursor
        setNextCursor(page.nextCursor)
        setSearchParams(
          (current) => {
            const next = new URLSearchParams(current)
            if (cursor) next.set('cursor', cursor)
            else next.delete('cursor')
            return next
          },
          { replace: true },
        )
      } catch (cause) {
        if (id === requestId.current) setError(toApiError(cause))
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [setSearchParams],
  )

  useEffect(() => {
    void load(startCursor.current, false, filters)
    return () => {
      requestId.current += 1
    }
  }, [load, filters])

  const setFilter = useCallback(
    (key: 'q' | 'template' | 'skill', value: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          const trimmed = value.trim()
          if (trimmed) next.set(key, trimmed)
          else next.delete(key)
          next.delete('cursor')
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const loadMore = () => {
    if (nextRef.current) void load(nextRef.current, true, filters)
  }
  const retry = () =>
    void load(items.length > 0 ? nextRef.current : startCursor.current, items.length > 0, filters)

  return {
    items,
    nextCursor,
    loading,
    error,
    loadMore,
    retry,
    filters: { q, template, skill },
    setFilter,
  }
}

import { useEffect, useRef, useState } from 'react'
import type { FocusEvent } from 'react'
import { useNavigationType } from 'react-router-dom'
import { Button, EmptyState, ErrorMessage, LoadingState, SectionHeader } from '@/components/ui'
import { ExploreCard, useExplorePortfolios, useWindowedRows } from '@/features/explore'
import { PageContainer } from '@/layouts'
import { exploreScrollEntry } from '@/services/storage/keys'

export const ExplorePage = () => {
  const { items, nextCursor, loading, error, loadMore, retry } = useExplorePortfolios()
  const navigationType = useNavigationType()
  const listRef = useRef<HTMLUListElement>(null)
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)
  const { rows, totalSize, measureRow } = useWindowedRows(items.length, listRef, { keepIndex: focusedIndex })
  const restored = useRef(false)

  // Remember where the feed was left so a back navigation (POP) returns to the same place.
  useEffect(() => {
    return () => exploreScrollEntry.write(window.scrollY)
  }, [])

  useEffect(() => {
    if (restored.current || navigationType !== 'POP' || loading || items.length === 0) return
    restored.current = true
    const saved = exploreScrollEntry.read()
    exploreScrollEntry.clear()
    if (saved && saved > 0) window.scrollTo(0, saved)
  }, [items.length, loading, navigationType])

  const onFocus = (event: FocusEvent<HTMLUListElement>) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-index]')
    if (row) setFocusedIndex(Number(row.dataset.index))
  }

  return (
    <PageContainer>
      <SectionHeader
        eyebrow="Discover"
        title="Explore portfolios"
        description="Recently minted or updated portfolios from the indexer. Each card is checked against the Folder contract when it scrolls into view."
      />
      {items.length > 0 ? (
        <ul
          ref={listRef}
          className="explore-list"
          aria-label="Recent portfolios"
          style={{ position: 'relative', height: totalSize }}
          onFocus={onFocus}
        >
          {rows.map(({ index, start }) => {
            const item = items[index]
            return (
              <ExploreCard
                key={item.owner}
                item={item}
                data-index={index}
                aria-setsize={nextCursor ? -1 : items.length}
                aria-posinset={index + 1}
                rowRef={(node) => measureRow(index, node)}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  transform: `translateY(${start}px)`,
                  paddingBottom: 'var(--space-4)',
                }}
              />
            )
          })}
        </ul>
      ) : null}
      {loading ? <LoadingState label="Loading portfolios…" /> : null}
      {error ? (
        <>
          <ErrorMessage message={error.message} />
          <div className="explore-more">
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState title="No portfolios yet" description="The indexer has not seen any minted portfolios." />
      ) : null}
      {!loading && !error && nextCursor ? (
        <div className="explore-more">
          <Button variant="secondary" onClick={loadMore}>
            Load more
          </Button>
        </div>
      ) : null}
    </PageContainer>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { FocusEvent } from 'react'
import { useNavigationType } from 'react-router-dom'
import { Button, EmptyState, ErrorMessage, LoadingState, SectionHeader } from '@/components/ui'
import { FormField } from '@/components/forms'
import { ExploreCard, useExplorePortfolios } from '@/features/explore'
import { PageContainer } from '@/layouts'
import { exploreScrollEntry } from '@/services/storage/keys'

export const ExplorePage = () => {
  const { items, nextCursor, loading, error, loadMore, retry, filters, setFilter } =
    useExplorePortfolios()

  return (
    <PageContainer>
      <SectionHeader
        eyebrow="Discover"
        title="Explore portfolios"
        description="Recently minted or updated portfolios from the indexer. Each card is checked against the Folder contract when it scrolls into view."
      />
      <div className="explore-filters" role="search">
        <FormField label="Name prefix" htmlFor="explore-q">
          <input
            id="explore-q"
            type="search"
            value={filters.q}
            placeholder="jane"
            onChange={(event) => setFilter('q', event.target.value)}
          />
        </FormField>
        <FormField label="Template" htmlFor="explore-template">
          <input
            id="explore-template"
            type="number"
            min={0}
            value={filters.template}
            placeholder="Any"
            onChange={(event) => setFilter('template', event.target.value)}
          />
        </FormField>
        <FormField label="Skill" htmlFor="explore-skill">
          <input
            id="explore-skill"
            type="text"
            value={filters.skill}
            placeholder="rust"
            onChange={(event) => setFilter('skill', event.target.value)}
          />
        </FormField>
      </div>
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

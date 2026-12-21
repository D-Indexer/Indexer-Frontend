import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'

export const WINDOW_ESTIMATE_SIZE = 160
export const WINDOW_OVERSCAN = 4

export interface WindowedRow {
  index: number
  start: number
}

interface WindowedRowsOptions {
  /** Height used for rows that have not been measured yet. */
  estimateSize?: number
  /** Extra rows rendered above and below the viewport. */
  overscan?: number
  /** Row that must stay mounted (e.g. the focused row), even when scrolled out of view. */
  keepIndex?: number | null
}

/**
 * Minimal window-scroll virtualiser for a list of variable-height rows.
 *
 * Only rows intersecting the viewport (plus overscan) are returned. Heights are measured with a
 * ResizeObserver once a row is mounted and cached by index; unmeasured rows use `estimateSize`.
 * The returned `totalSize` is applied to the list container so the scrollbar keeps its full length.
 */
export const useWindowedRows = (
  count: number,
  containerRef: RefObject<HTMLElement>,
  { estimateSize = WINDOW_ESTIMATE_SIZE, overscan = WINDOW_OVERSCAN, keepIndex = null }: WindowedRowsOptions = {},
) => {
  const heights = useRef(new Map<number, number>())
  const [revision, setRevision] = useState(0)
  const [viewport, setViewport] = useState({ top: 0, height: 0 })

  const rowNodes = useRef(new Map<number, HTMLElement>())
  const indexByNode = useRef(new WeakMap<Element, number>())
  const observer = useRef<ResizeObserver | null>(null)

  useEffect(
    () => () => {
      observer.current?.disconnect()
      observer.current = null
      rowNodes.current.clear()
    },
    [],
  )

  /**
   * Callback ref: `ref={(node) => measureRow(index, node)}` on each rendered row.
   * The observer is created lazily because refs attach before effects run.
   */
  const measureRow = useCallback((index: number, node: HTMLElement | null) => {
    const previous = rowNodes.current.get(index)
    if (previous === node) return
    if (previous) {
      observer.current?.unobserve(previous)
      rowNodes.current.delete(index)
    }
    if (!node) return
    if (!observer.current && typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver((entries) => {
        let changed = false
        for (const entry of entries) {
          const rowIndex = indexByNode.current.get(entry.target)
          if (rowIndex === undefined) continue
          const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height
          if (heights.current.get(rowIndex) !== height) {
            heights.current.set(rowIndex, height)
            changed = true
          }
        }
        if (changed) setRevision((value) => value + 1)
      })
    }
    rowNodes.current.set(index, node)
    indexByNode.current.set(node, index)
    observer.current?.observe(node)
  }, [])

  const { starts, totalSize } = useMemo(() => {
    const offsets = new Array<number>(count + 1)
    offsets[0] = 0
    for (let index = 0; index < count; index += 1) {
      offsets[index + 1] = offsets[index] + (heights.current.get(index) ?? estimateSize)
    }
    return { starts: offsets, totalSize: offsets[count] ?? 0 }
    // `revision` changes after a measurement, so the offsets are rebuilt from the cached heights.
  }, [count, estimateSize, revision])

  const updateViewport = useCallback(() => {
    const node = containerRef.current
    if (!node) return
    const top = Math.max(0, -node.getBoundingClientRect().top)
    setViewport({ top, height: window.innerHeight })
  }, [containerRef])

  useLayoutEffect(updateViewport, [updateViewport, count])

  useEffect(() => {
    window.addEventListener('scroll', updateViewport, { passive: true })
    window.addEventListener('resize', updateViewport)
    return () => {
      window.removeEventListener('scroll', updateViewport)
      window.removeEventListener('resize', updateViewport)
    }
  }, [updateViewport])

  const rows = useMemo<WindowedRow[]>(() => {
    if (count === 0) return []
    const lastIndex = count - 1
    const indexAt = (offset: number) => {
      let low = 0
      let high = lastIndex
      while (low < high) {
        const mid = Math.ceil((low + high) / 2)
        if (starts[mid] <= offset) low = mid
        else high = mid - 1
      }
      return low
    }
    const first = Math.max(0, indexAt(viewport.top) - overscan)
    const last = Math.min(lastIndex, indexAt(viewport.top + viewport.height) + overscan)
    const indices: number[] = []
    for (let index = first; index <= last; index += 1) indices.push(index)
    if (keepIndex !== null && keepIndex >= 0 && keepIndex <= lastIndex && (keepIndex < first || keepIndex > last)) {
      indices.push(keepIndex)
      indices.sort((a, b) => a - b)
    }
    return indices.map((index) => ({ index, start: starts[index] }))
  }, [count, starts, viewport, overscan, keepIndex])

  return { rows, totalSize, measureRow }
}

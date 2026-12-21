import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { computePosition, type Placement, type Position } from './positioning'

export interface UseFloatingOptions {
  open: boolean
  placement?: Placement
  offset?: number
  padding?: number
}

/**
 * Positions a floating element against an anchor element, recomputing on scroll and resize
 * (capture phase, so nested scroll containers are covered) while `open` is true.
 */
export const useFloating = <A extends HTMLElement, F extends HTMLElement>(
  anchorRef: RefObject<A | null>,
  floatingRef: RefObject<F | null>,
  { open, placement = 'bottom', offset = 8, padding = 8 }: UseFloatingOptions,
) => {
  const [position, setPosition] = useState<Position | null>(null)

  const update = useCallback(() => {
    const anchor = anchorRef.current
    const floating = floatingRef.current
    if (!anchor || !floating) return
    const rect = anchor.getBoundingClientRect()
    const next = computePosition(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      { width: floating.offsetWidth, height: floating.offsetHeight },
      placement,
      { width: window.innerWidth, height: window.innerHeight },
      { offset, padding },
    )
    setPosition(next)
  }, [anchorRef, floatingRef, offset, padding, placement])

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return undefined
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [open, update])

  return position
}

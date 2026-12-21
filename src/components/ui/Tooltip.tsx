import { useCallback, useEffect, useId, useRef, useState, type PropsWithChildren, type ReactNode } from 'react'
import { classNames } from '@/utils/classNames'
import type { Placement } from './positioning'
import { useFloating } from './useFloating'

interface TooltipProps {
  /** Tooltip content. */
  content: ReactNode
  placement?: Placement
  className?: string
}

/**
 * Tooltip satisfying WCAG 1.4.13: shown on hover and focus, hoverable (the tooltip stays open
 * while the pointer is over it), dismissable with Escape, and persistent until the pointer
 * leaves both trigger and tooltip or focus moves away.
 */
export const Tooltip = ({ children, className, content, placement = 'top' }: PropsWithChildren<TooltipProps>) => {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLSpanElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const closeTimer = useRef<number | undefined>(undefined)
  const position = useFloating(triggerRef, tooltipRef, { open, placement, offset: 6 })

  const cancelClose = () => window.clearTimeout(closeTimer.current)
  const scheduleClose = useCallback(() => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 100)
  }, [])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <span
      ref={triggerRef}
      className={classNames('tooltip', className)}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => {
        cancelClose()
        setOpen(true)
      }}
      onMouseLeave={scheduleClose}
      onFocus={() => {
        cancelClose()
        setOpen(true)
      }}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open ? (
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          className="tooltip__bubble"
          style={{
            position: 'fixed',
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? 'visible' : 'hidden',
          }}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        >
          {content}
        </div>
      ) : null}
    </span>
  )
}

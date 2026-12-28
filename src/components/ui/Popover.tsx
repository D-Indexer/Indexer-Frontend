import { useCallback, useEffect, useId, useRef, useState, type PropsWithChildren, type ReactNode } from 'react'
import { classNames } from '@/utils/classNames'
import type { Placement } from './positioning'
import { useDismiss } from './useDismiss'
import { useFloating } from './useFloating'

interface PopoverProps {
  /** Content rendered inside the trigger button. */
  trigger: ReactNode
  /** Accessible name for the trigger when its content is not self-describing. */
  triggerLabel?: string
  placement?: Placement
  className?: string
  /** Controlled open state; omit for uncontrolled usage. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * Headless popover: a trigger button with `aria-expanded`/`aria-controls`, a non-modal panel
 * positioned with collision awareness, outside-click and Escape dismissal, and focus restore.
 */
export const Popover = ({
  children,
  className,
  onOpenChange,
  open: controlledOpen,
  placement = 'bottom',
  trigger,
  triggerLabel,
}: PropsWithChildren<PopoverProps>) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const open = controlledOpen ?? uncontrolledOpen
  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next)
      onOpenChange?.(next)
    },
    [controlledOpen, onOpenChange],
  )

  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const position = useFloating(triggerRef, panelRef, { open, placement })

  useDismiss(open, [triggerRef, panelRef], () => setOpen(false))

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
      if (focusable.length === 0) return
      const active = document.activeElement
      if (event.shiftKey && active === focusable[0]) {
        event.preventDefault()
        triggerRef.current?.focus()
      } else if (!event.shiftKey && active === focusable[focusable.length - 1]) {
        event.preventDefault()
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <span className={classNames('popover', className)}>
      <button
        ref={triggerRef}
        type="button"
        className="popover__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={triggerLabel}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          className="popover__panel"
          style={{
            position: 'fixed',
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? 'visible' : 'hidden',
          }}
        >
          {children}
        </div>
      ) : null}
    </span>
  )
}

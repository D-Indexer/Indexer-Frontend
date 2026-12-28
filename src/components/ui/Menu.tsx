import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { classNames } from '@/utils/classNames'
import type { Placement } from './positioning'
import { useDismiss } from './useDismiss'
import { useFloating } from './useFloating'

export interface MenuItem {
  id: string
  label: ReactNode
  onSelect: () => void
  disabled?: boolean
}

interface MenuProps {
  /** Content rendered inside the trigger button. */
  trigger: ReactNode
  triggerLabel?: string
  items: MenuItem[]
  placement?: Placement
  className?: string
}

/**
 * Headless menu button following the APG menu button pattern: `aria-haspopup="menu"`,
 * roving focus with Arrow/Home/End, Enter/Space activation, Escape and outside-click
 * dismissal, and focus restore to the trigger.
 */
export const Menu = ({ className, items, placement = 'bottom', trigger, triggerLabel }: MenuProps) => {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const position = useFloating(triggerRef, menuRef, { open, placement })

  const enabledIndexes = items.reduce<number[]>((acc, item, index) => {
    if (!item.disabled) acc.push(index)
    return acc
  }, [])

  const focusItem = useCallback((index: number) => {
    const menu = menuRef.current
    if (!menu) return
    const nodes = menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
    nodes[index]?.focus()
  }, [])

  const close = useCallback(
    (restoreFocus = true) => {
      setOpen(false)
      setActiveIndex(-1)
      if (restoreFocus) triggerRef.current?.focus()
    },
    [],
  )

  useDismiss(open, [triggerRef, menuRef], () => close())

  useEffect(() => {
    if (!open) return
    focusItem(0)
  }, [focusItem, open])

  const openMenu = (index: number) => {
    setOpen(true)
    setActiveIndex(index)
  }

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openMenu(0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu(Math.max(enabledIndexes.length - 1, 0))
    }
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = enabledIndexes.indexOf(activeIndex)
    const move = (next: number) => {
      event.preventDefault()
      const index = enabledIndexes[(next + enabledIndexes.length) % enabledIndexes.length]
      if (index === undefined) return
      setActiveIndex(index)
      focusItem(enabledIndexes.indexOf(index))
    }
    switch (event.key) {
      case 'ArrowDown':
        move(current + 1)
        break
      case 'ArrowUp':
        move(current - 1)
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(enabledIndexes.length - 1)
        break
      case 'Tab':
        close(false)
        break
      default:
        break
    }
  }

  return (
    <span className={classNames('menu', className)}>
      <button
        ref={triggerRef}
        type="button"
        className="menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        onClick={() => (open ? close() : openMenu(0))}
        onKeyDown={onTriggerKeyDown}
      >
        {trigger}
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          className="menu__list"
          style={{
            position: 'fixed',
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? 'visible' : 'hidden',
          }}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled || undefined}
              className="menu__item"
              onClick={() => {
                if (item.disabled) return
                item.onSelect()
                close()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  )
}

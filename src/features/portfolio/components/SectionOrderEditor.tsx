import { useEffect, useState } from 'react'
import { Button } from '@/components/ui'
import { humanizeField } from '@/utils/format'
import { moveSectionKey } from '@/utils/sectionOrder'

interface SectionOrderEditorProps {
  id: string
  /** Section keys in their current display order. */
  order: string[]
  onChange: (order: string[]) => void
}

/**
 * Keyboard-operable reordering of template sections. Each move is announced through a polite live region,
 * and focus follows the moved section's controls so repeated presses keep working.
 */
export const SectionOrderEditor = ({ id, onChange, order }: SectionOrderEditorProps) => {
  const [announcement, setAnnouncement] = useState('')
  const [pending, setPending] = useState<{ field: string; delta: -1 | 1 } | null>(null)

  // Runs after the reordered list has committed, so the buttons exist at their new positions.
  useEffect(() => {
    if (!pending) return
    const direction = pending.delta < 0 ? 'up' : 'down'
    const preferred = document.getElementById(`${id}-${pending.field}-${direction}`)
    const fallback = document.getElementById(`${id}-${pending.field}-${direction === 'up' ? 'down' : 'up'}`)
    ;(preferred?.hasAttribute('disabled') ? fallback : preferred)?.focus()
    setPending(null)
  }, [id, order, pending])

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= order.length) return
    const field = order[index]
    onChange(moveSectionKey(order, index, delta))
    setPending({ field, delta })
    setAnnouncement(`${humanizeField(field)} moved to position ${target + 1} of ${order.length}.`)
  }

  return (
    <div className="field section-order" role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-help`}>
      <h3 id={`${id}-label`}>Section order</h3>
      <p className="field__help" id={`${id}-help`}>
        Choose the order in which sections appear on your public portfolio.
      </p>
      <ol>
        {order.map((field, index) => {
          const label = humanizeField(field)
          return (
            <li key={field} className="section-order__item">
              <span>{label}</span>{' '}
              <Button
                type="button"
                variant="ghost"
                id={`${id}-${field}-up`}
                aria-label={`Move ${label} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                Up
              </Button>
              <Button
                type="button"
                variant="ghost"
                id={`${id}-${field}-down`}
                aria-label={`Move ${label} down`}
                disabled={index === order.length - 1}
                onClick={() => move(index, 1)}
              >
                Down
              </Button>
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  )
}

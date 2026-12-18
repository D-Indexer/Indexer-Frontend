import { useState } from 'react'
import { Button } from '@/components/ui'
import type { LintHint } from './rules'

interface ContentLintHintsProps {
  hints: LintHint[]
  /** Prefix for element ids so multiple editors on one page stay unique. */
  idPrefix: string
  label?: string
}

/**
 * Inline, dismissible accessibility hints for the editor. Advisory only: nothing here blocks
 * publishing. The region is announced politely to screen readers and each hint is a list item.
 */
export const ContentLintHints = ({ hints, idPrefix, label = 'Accessibility hints' }: ContentLintHintsProps) => {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const visible = hints.filter((hint) => !dismissed.has(`${hint.ruleId}:${hint.line ?? 0}`))

  if (visible.length === 0) return null

  return (
    <div className="content-lint" role="region" aria-label={label} aria-live="polite" id={`${idPrefix}-lint`}>
      <div className="content-lint__header">
        <p className="content-lint__title">Accessibility hints</p>
        <Button
          type="button"
          variant="secondary"
          aria-label="Dismiss all accessibility hints"
          onClick={() => setDismissed(new Set(hints.map((hint) => `${hint.ruleId}:${hint.line ?? 0}`)))}
        >
          Dismiss all
        </Button>
      </div>
      <ul className="content-lint__list">
        {visible.map((hint) => {
          const key = `${hint.ruleId}:${hint.line ?? 0}`
          return (
            <li key={key} className="content-lint__item">
              <span>
                {hint.line ? `Line ${hint.line}: ` : ''}
                {hint.message}
              </span>
              <Button
                type="button"
                variant="secondary"
                aria-label={`Dismiss hint: ${hint.message}`}
                onClick={() => setDismissed((current) => new Set(current).add(key))}
              >
                Dismiss
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

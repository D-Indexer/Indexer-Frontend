import type { PublishChecklistItem } from '../utils/publishChecklist'
import { hasPublishWarnings } from '../utils/publishChecklist'

interface PublishChecklistProps {
  items: PublishChecklistItem[]
}

/** Pre-publish checklist. Items are advisory; the summary is announced politely to screen readers. */
export const PublishChecklist = ({ items }: PublishChecklistProps) => {
  const warningCount = items.filter((item) => item.severity === 'warning').length
  const summary = items.length === 0 ? 'Pre-publish checks passed.' : hasPublishWarnings(items) ? `${warningCount} pre-publish ${warningCount === 1 ? 'warning' : 'warnings'}.` : 'Pre-publish checks passed with notes.'

  return (
    <section className="publish-checklist" aria-labelledby="publish-checklist-title">
      <h3 id="publish-checklist-title" className="publish-checklist__title">Pre-publish checklist</h3>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {summary}
      </p>
      {items.length === 0 ? (
        <p className="field__help">All checks passed.</p>
      ) : (
        <ul className="publish-checklist__items">
          {items.map((item) => (
            <li key={item.id} className={`publish-checklist__item publish-checklist__item--${item.severity}`}>
              <span className="publish-checklist__label">{item.severity === 'warning' ? 'Warning: ' : 'Note: '}</span>
              {item.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

import { Button } from '@/components/ui'
import type { PublishChecklistResult } from '../utils/publishChecklist'

interface PublishChecklistProps {
  result: PublishChecklistResult
  onEdit: () => void
  onPublish: () => void
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** Pre-publish checklist. Warnings can be acknowledged; schema errors block publishing. */
export const PublishChecklist = ({ onEdit, onPublish, result }: PublishChecklistProps) => {
  const blocked = result.errors.length > 0
  const summary = blocked
    ? `${plural(result.errors.length, 'error')} must be fixed before publishing.`
    : `${plural(result.warnings.length, 'warning')} to review. You can publish after acknowledging them.`
  const items = [...result.errors, ...result.warnings, ...result.info]

  return (
    <section className="notice notice--warning notice--stack" aria-labelledby="publish-checklist-title">
      <h3 id="publish-checklist-title">Before you publish</h3>
      <p role="status" aria-live="polite">{summary}</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span className="sr-only">{item.severity === 'error' ? 'Error: ' : item.severity === 'info' ? 'Note: ' : 'Warning: '}</span>
            {item.message}
          </li>
        ))}
      </ul>
      <div>
        {blocked ? null : (
          <Button type="button" onClick={onPublish}>
            Publish anyway
          </Button>
        )}{' '}
        <Button type="button" variant="secondary" onClick={onEdit}>
          Edit first
        </Button>
      </div>
    </section>
  )
}

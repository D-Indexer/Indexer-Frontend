import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button, Card } from '@/components/ui'
import { PortfolioView } from '@/features/public-portfolio'
import { createStorageEntry } from '@/services/storage/storage'
import type { PortfolioContent } from '@/types'

/** Device-width frames the live preview can be sized to. */
export const PREVIEW_WIDTHS = [360, 768, 1280] as const
export type PreviewWidth = (typeof PREVIEW_WIDTHS)[number]
export type EditorMode = 'edit' | 'split' | 'preview'

const EDITOR_MODES: EditorMode[] = ['edit', 'split', 'preview']
const PREVIEW_DEBOUNCE_MS = 250

interface PreviewPrefs {
  mode: EditorMode
  width: PreviewWidth
}

const DEFAULT_PREFS: PreviewPrefs = { mode: 'split', width: 360 }

const isPrefs = (value: unknown): value is PreviewPrefs => {
  if (typeof value !== 'object' || value === null) return false
  const { mode, width } = value as Partial<PreviewPrefs>
  return EDITOR_MODES.includes(mode as EditorMode) && PREVIEW_WIDTHS.includes(width as PreviewWidth)
}

/** Editor layout and frame width survive reloads. */
export const previewPrefsStorage = createStorageEntry<PreviewPrefs>('portfolio.preview', { version: 1, validate: isPrefs })

const readPrefs = (): PreviewPrefs => previewPrefsStorage.read() ?? DEFAULT_PREFS

/** Re-renders with `value` once it has stopped changing for `delay` ms. */
const useDebouncedKey = (value: string, delay: number): string => {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

interface PortfolioPreviewProps {
  children: ReactNode
  /** Content built from the in-progress form values. */
  content: PortfolioContent
  templateId: number | null
}

/**
 * Wraps the editor form with a live preview that renders the same `PortfolioView` as the public
 * page, so template layout, theme and sanitisation match what will be published.
 */
export const PortfolioPreview = ({ children, content, templateId }: PortfolioPreviewProps) => {
  const [prefs, setPrefs] = useState<PreviewPrefs>(readPrefs)
  const updatePrefs = (next: PreviewPrefs) => {
    setPrefs(next)
    previewPrefsStorage.write(next)
  }

  // Debounce on the serialised content so the preview re-renders at most once per pause in typing.
  const debouncedKey = useDebouncedKey(JSON.stringify(content), PREVIEW_DEBOUNCE_MS)
  const shown = useMemo(() => JSON.parse(debouncedKey) as PortfolioContent, [debouncedKey])

  const cycleMode = () => {
    const next = EDITOR_MODES[(EDITOR_MODES.indexOf(prefs.mode) + 1) % EDITOR_MODES.length]
    updatePrefs({ ...prefs, mode: next })
  }

  return (
    <div
      className={`editor-split editor-split--${prefs.mode}`}
      onKeyDown={(event) => {
        // Alt+P cycles edit → split → preview, without needing a mouse.
        if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'p') {
          event.preventDefault()
          cycleMode()
        }
      }}
    >
      <div className="editor-split__form">{children}</div>
      <aside className="editor-split__preview" aria-label="Live preview">
        <div className="portfolio-preview__toolbar" role="toolbar" aria-label="Preview controls">
          <div role="group" aria-label="Editor layout">
            {EDITOR_MODES.map((mode) => (
              <Button
                key={mode}
                type="button"
                variant="secondary"
                aria-pressed={prefs.mode === mode}
                onClick={() => updatePrefs({ ...prefs, mode })}
              >
                {mode === 'edit' ? 'Edit' : mode === 'split' ? 'Split' : 'Preview'}
              </Button>
            ))}
          </div>
          <div role="group" aria-label="Preview width">
            {PREVIEW_WIDTHS.map((width) => (
              <Button
                key={width}
                type="button"
                variant="secondary"
                aria-pressed={prefs.width === width}
                onClick={() => updatePrefs({ ...prefs, width })}
              >
                {width}px
              </Button>
            ))}
          </div>
        </div>
        <div className="portfolio-preview" style={{ width: `min(100%, ${prefs.width}px)` }}>
          <Card>
            <PortfolioView content={shown} templateId={templateId} />
          </Card>
        </div>
      </aside>
    </div>
  )
}

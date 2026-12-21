import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'

export interface ComboboxOption {
  disabled?: boolean
  label: string
  value: string
}

interface ComboboxProps {
  /** Async options; when `loading` is true a loading state is shown instead. */
  options: ComboboxOption[]
  value: string
  onChange: (value: string) => void
  id?: string
  label?: string
  placeholder?: string
  loading?: boolean
  disabled?: boolean
  error?: string
  helpText?: string
  emptyMessage?: string
  loadingMessage?: string
  /** Optional async loader; when provided, options are fetched on open. */
  loadOptions?: () => Promise<ComboboxOption[]>
}

const normalize = (text: string) => text.trim().toLowerCase()

/**
 * WAI-ARIA 1.2 combobox (editable, listbox popup) with typeahead, Home/End/Escape handling,
 * async options with loading/empty states and a live-region result count.
 */
export const Combobox = ({
  disabled = false,
  emptyMessage = 'No results',
  error,
  helpText,
  id,
  label,
  loadOptions,
  loading = false,
  loadingMessage = 'Loading…',
  onChange,
  options,
  placeholder,
  value,
}: ComboboxProps) => {
  const generatedId = useId()
  const baseId = id ?? generatedId
  const listboxId = `${baseId}-listbox`
  const descriptionId = `${baseId}-description`
  const errorId = `${baseId}-error`

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [asyncOptions, setAsyncOptions] = useState<ComboboxOption[] | null>(null)
  const [asyncLoading, setAsyncLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const source = asyncOptions ?? options
  const isLoading = loading || asyncLoading

  const selectedLabel = useMemo(
    () => source.find((option) => option.value === value)?.label ?? '',
    [source, value],
  )

  const filtered = useMemo(() => {
    const term = normalize(query)
    if (!term) return source
    return source.filter((option) => normalize(option.label).includes(term))
  }, [query, source])

  const enabledIndexes = useMemo(
    () => filtered.map((option, index) => (option.disabled ? -1 : index)).filter((index) => index >= 0),
    [filtered],
  )

  useEffect(() => {
    if (!open || !loadOptions) return
    let cancelled = false
    setAsyncLoading(true)
    loadOptions()
      .then((result) => {
        if (!cancelled) setAsyncOptions(result)
      })
      .catch(() => {
        if (!cancelled) setAsyncOptions([])
      })
      .finally(() => {
        if (!cancelled) setAsyncLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, loadOptions])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    node?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex, open])

  const openList = () => {
    if (disabled) return
    setOpen(true)
    setQuery('')
    const selectedIndex = filtered.findIndex((option) => option.value === value && !option.disabled)
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? -1))
  }

  const closeList = () => {
    setOpen(false)
    setActiveIndex(-1)
    setQuery('')
  }

  const commit = (option: ComboboxOption) => {
    if (option.disabled) return
    onChange(option.value)
    closeList()
    inputRef.current?.focus()
  }

  const moveActive = (direction: 1 | -1) => {
    if (!enabledIndexes.length) return
    const currentPosition = enabledIndexes.indexOf(activeIndex)
    const nextPosition =
      currentPosition === -1
        ? direction === 1
          ? 0
          : enabledIndexes.length - 1
        : (currentPosition + direction + enabledIndexes.length) % enabledIndexes.length
    setActiveIndex(enabledIndexes[nextPosition])
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!open) openList()
        else moveActive(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        if (!open) openList()
        else moveActive(-1)
        break
      case 'Home':
        if (open) {
          event.preventDefault()
          setActiveIndex(enabledIndexes[0] ?? -1)
        }
        break
      case 'End':
        if (open) {
          event.preventDefault()
          setActiveIndex(enabledIndexes[enabledIndexes.length - 1] ?? -1)
        }
        break
      case 'Enter':
        if (open && activeIndex >= 0 && filtered[activeIndex]) {
          event.preventDefault()
          commit(filtered[activeIndex])
        }
        break
      case 'Escape':
        if (open) {
          event.preventDefault()
          closeList()
        }
        break
      case 'Tab':
        if (open) closeList()
        break
      default:
        break
    }
  }

  const describedBy = [error ? errorId : null, helpText ? descriptionId : null].filter(Boolean).join(' ') || undefined
  const activeOption = activeIndex >= 0 ? filtered[activeIndex] : undefined
  const resultCount = filtered.length

  return (
    <div className="combobox">
      {label ? (
        <label className="field__label" htmlFor={baseId}>
          {label}
        </label>
      ) : null}
      <input
        ref={inputRef}
        id={baseId}
        className="combobox__input"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open && activeOption ? `${baseId}-option-${activeIndex}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={open ? query : selectedLabel}
        onChange={(event) => {
          setQuery(event.target.value)
          if (!open) setOpen(true)
          setActiveIndex(-1)
        }}
        onClick={() => {
          if (!open) openList()
        }}
        onKeyDown={handleKeyDown}
        onBlur={closeList}
      />
      {helpText ? (
        <p className="field__help" id={descriptionId}>
          {helpText}
        </p>
      ) : null}
      {error ? (
        <p className="field__error" id={errorId}>
          {error}
        </p>
      ) : null}
      <ul
        ref={listRef}
        id={listboxId}
        className="combobox__listbox"
        role="listbox"
        hidden={!open}
        aria-label={label}
      >
        {open && isLoading ? (
          <li className="combobox__status" role="presentation">
            {loadingMessage}
          </li>
        ) : null}
        {open && !isLoading && resultCount === 0 ? (
          <li className="combobox__status" role="presentation">
            {emptyMessage}
          </li>
        ) : null}
        {open && !isLoading
          ? filtered.map((option, index) => (
              <li
                key={option.value}
                id={`${baseId}-option-${index}`}
                data-index={index}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled ? true : undefined}
                className={index === activeIndex ? 'combobox__option combobox__option--active' : 'combobox__option'}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => {
                  if (!option.disabled) setActiveIndex(index)
                }}
                onClick={() => commit(option)}
              >
                {option.label}
              </li>
            ))
          : null}
      </ul>
      <span className="visually-hidden" role="status" aria-live="polite">
        {open && !isLoading ? `${resultCount} result${resultCount === 1 ? '' : 's'} available` : ''}
      </span>
    </div>
  )
}

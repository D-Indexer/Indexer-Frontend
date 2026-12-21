import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PortfolioContent } from '@/types'
import { SandboxedTemplate } from './SandboxedTemplate'

const content: PortfolioContent = {
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 999,
  name: 'Jane Doe',
  headline: 'Engineer',
  bio: 'Builds things.',
  skills: ['Rust'],
  links: [],
  sections: {},
  updated_at: '2026-01-01T00:00:00Z',
}

const frameOf = () => document.querySelector('iframe') as HTMLIFrameElement

/** Dispatches a message as if it came from the sandboxed frame (opaque origin "null"). */
const fromFrame = (data: unknown, origin = 'null') => {
  const frame = frameOf()
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: frame.contentWindow }))
  })
}

describe('SandboxedTemplate', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders the template in a frame with only allow-scripts (no same-origin access)', () => {
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} />)

    const frame = frameOf()
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(frame.getAttribute('srcdoc')).toContain('<p>Portfolio</p>')
  })

  it('sends render content to the frame after it reports ready', () => {
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} />)
    const frameWindow = frameOf().contentWindow as Window
    const postMessage = vi.spyOn(frameWindow, 'postMessage').mockImplementation(() => undefined)

    fromFrame({ v: 1, type: 'ready' })

    expect(postMessage).toHaveBeenCalledWith({ v: 1, type: 'render', content }, '*')
  })

  it('ignores messages from a different origin', () => {
    vi.useFakeTimers()
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} timeoutMs={1000} />)

    fromFrame({ v: 1, type: 'error', message: 'spoofed' }, 'https://evil.example')

    // A spoofed error must not trigger the fallback; the frame stays mounted.
    expect(frameOf()).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('article')).toHaveClass('portfolio--generic')
  })

  it('ignores messages whose source is not the template frame', () => {
    vi.useFakeTimers()
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} timeoutMs={1000} />)

    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data: { v: 1, type: 'resize', height: 200 }, origin: 'null' }))
    })

    // A resize from another window must not count as a render; the timeout still applies.
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('article')).toHaveClass('portfolio--generic')
  })

  it('falls back to GenericLayout when the frame reports an error', () => {
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} />)

    fromFrame({ v: 1, type: 'error', message: 'boom' })

    expect(screen.getByRole('article')).toHaveClass('portfolio--generic')
    expect(screen.getByRole('heading', { level: 1, name: 'Jane Doe' })).toBeInTheDocument()
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('falls back to GenericLayout when the frame never renders before the timeout', () => {
    vi.useFakeTimers()
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} timeoutMs={2000} />)

    act(() => vi.advanceTimersByTime(1999))
    expect(document.querySelector('iframe')).not.toBeNull()

    act(() => vi.advanceTimersByTime(1))
    expect(document.querySelector('iframe')).toBeNull()
    expect(screen.getByRole('article')).toHaveClass('portfolio--generic')
  })

  it('stays on the template once a valid resize arrives, so the timeout does not apply', () => {
    vi.useFakeTimers()
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} timeoutMs={1000} />)

    fromFrame({ v: 1, type: 'resize', height: 480 })
    act(() => vi.advanceTimersByTime(5000))

    expect(frameOf()).toBeInTheDocument()
    expect(frameOf().style.height).toBe('480px')
  })

  it('ignores messages with an unsupported protocol version', () => {
    vi.useFakeTimers()
    render(<SandboxedTemplate html="<p>Portfolio</p>" content={content} timeoutMs={1000} />)

    fromFrame({ v: 99, type: 'resize', height: 480 })
    act(() => vi.advanceTimersByTime(1000))

    expect(screen.getByRole('article')).toHaveClass('portfolio--generic')
  })
})

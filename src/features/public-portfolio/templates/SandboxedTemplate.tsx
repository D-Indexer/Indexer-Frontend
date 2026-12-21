import { useEffect, useMemo, useRef, useState } from 'react'
import type { PortfolioContent } from '@/types'
import { GenericLayout } from './layouts/GenericLayout'
import { buildSandboxDocument, parseFrameMessage, TEMPLATE_PROTOCOL_VERSION } from './sandboxProtocol'

/** Time allowed for a template to render (first valid `resize`) before falling back to GenericLayout. */
export const DEFAULT_RENDER_TIMEOUT_MS = 5_000

interface SandboxedTemplateProps {
  /** Template document (HTML with inline CSS/JS). Must already be verified against its on-chain CID. */
  html: string
  content: PortfolioContent
  timeoutMs?: number
}

type Status = 'loading' | 'ready' | 'failed'

/**
 * Renders a third-party template in an opaque-origin iframe (`sandbox="allow-scripts"`, no
 * `allow-same-origin`), so it cannot read the app's storage, wallet state or cookies. Falls back to
 * GenericLayout on a protocol error, a template error, or if the frame does not render in time.
 */
export const SandboxedTemplate = ({ html, content, timeoutMs = DEFAULT_RENDER_TIMEOUT_MS }: SandboxedTemplateProps) => {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const contentRef = useRef(content)
  const frameReadyRef = useRef(false)
  const [status, setStatus] = useState<Status>('loading')
  const [height, setHeight] = useState(0)
  const srcDoc = useMemo(() => buildSandboxDocument(html), [html])

  contentRef.current = content

  const postRender = () => {
    // The frame's origin is opaque, so a specific targetOrigin cannot be used; the payload is public portfolio data.
    frameRef.current?.contentWindow?.postMessage(
      { v: TEMPLATE_PROTOCOL_VERSION, type: 'render', content: contentRef.current },
      '*',
    )
  }

  // Push content updates to a frame that has already announced itself.
  useEffect(() => {
    if (frameReadyRef.current) postRender()
    // postRender only reads refs, so depending on `content` alone is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content])

  useEffect(() => {
    frameReadyRef.current = false
    setStatus('loading')
    const fail = () => setStatus('failed')
    const timer = window.setTimeout(fail, timeoutMs)

    const onMessage = (event: MessageEvent) => {
      // Opaque-origin frames report the origin as "null"; accept only messages from this exact frame.
      const frame = frameRef.current
      if (!frame || event.origin !== 'null' || event.source !== frame.contentWindow) return
      const message = parseFrameMessage(event.data)
      if (!message) return

      if (message.type === 'ready') {
        frameReadyRef.current = true
        postRender()
      } else if (message.type === 'resize') {
        window.clearTimeout(timer)
        setHeight(message.height)
        setStatus('ready')
      } else {
        window.clearTimeout(timer)
        console.error('Sandboxed template error, falling back to GenericLayout:', message.message)
        fail()
      }
    }

    window.addEventListener('message', onMessage)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
    }
    // postRender reads refs only; the listener is rebuilt when the document or timeout changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcDoc, timeoutMs])

  if (status === 'failed') {
    return <GenericLayout content={content} />
  }

  return (
    <iframe
      ref={frameRef}
      title={`${content.name} portfolio`}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      style={{ width: '100%', height, border: 0, display: 'block' }}
    />
  )
}

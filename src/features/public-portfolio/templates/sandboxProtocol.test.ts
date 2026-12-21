import { describe, expect, it } from 'vitest'
import { buildSandboxDocument, MAX_FRAME_HEIGHT, parseFrameMessage, TEMPLATE_CSP } from './sandboxProtocol'

describe('parseFrameMessage', () => {
  it('accepts well-formed ready, resize and error messages of the current version', () => {
    expect(parseFrameMessage({ v: 1, type: 'ready' })).toEqual({ v: 1, type: 'ready' })
    expect(parseFrameMessage({ v: 1, type: 'resize', height: 320 })).toEqual({ v: 1, type: 'resize', height: 320 })
    expect(parseFrameMessage({ v: 1, type: 'error', message: 'boom' })).toEqual({ v: 1, type: 'error', message: 'boom' })
  })

  it('rejects unknown versions and missing versions', () => {
    expect(parseFrameMessage({ v: 2, type: 'ready' })).toBeNull()
    expect(parseFrameMessage({ type: 'ready' })).toBeNull()
  })

  it('rejects unknown types and non-object payloads', () => {
    expect(parseFrameMessage({ v: 1, type: 'navigate', url: 'https://example.com' })).toBeNull()
    expect(parseFrameMessage('ready')).toBeNull()
    expect(parseFrameMessage(null)).toBeNull()
    expect(parseFrameMessage(['v', 1])).toBeNull()
  })

  it('rejects invalid resize heights and clamps oversized ones', () => {
    expect(parseFrameMessage({ v: 1, type: 'resize', height: '100' })).toBeNull()
    expect(parseFrameMessage({ v: 1, type: 'resize', height: -1 })).toBeNull()
    expect(parseFrameMessage({ v: 1, type: 'resize', height: Number.NaN })).toBeNull()
    expect(parseFrameMessage({ v: 1, type: 'resize', height: 1e9 })).toEqual({
      v: 1,
      type: 'resize',
      height: MAX_FRAME_HEIGHT,
    })
  })

  it('truncates long error messages and substitutes a default when missing', () => {
    const long = parseFrameMessage({ v: 1, type: 'error', message: 'x'.repeat(1000) })
    expect(long?.type === 'error' && long.message.length).toBe(200)
    expect(parseFrameMessage({ v: 1, type: 'error' })).toEqual({ v: 1, type: 'error', message: 'Template error' })
  })
})

describe('buildSandboxDocument', () => {
  it('puts the CSP and bootstrap before the template markup', () => {
    const doc = buildSandboxDocument('<h1>Hi</h1>')
    expect(doc.indexOf('Content-Security-Policy')).toBeGreaterThan(-1)
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<h1>Hi</h1>'))
    expect(doc.indexOf('<script>')).toBeLessThan(doc.indexOf('<h1>Hi</h1>'))
    expect(doc.endsWith('<h1>Hi</h1>')).toBe(true)
  })

  it('forbids network access and nested frames in the CSP', () => {
    expect(TEMPLATE_CSP).toContain("default-src 'none'")
    expect(TEMPLATE_CSP).toContain("connect-src 'none'")
    expect(TEMPLATE_CSP).toContain("frame-src 'none'")
  })
})

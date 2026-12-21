import { describe, expect, it, vi } from 'vitest'
import { createRumReporter, sanitizeAttribution, type RumPayload } from './rum'

const endpoint = 'https://rum.example.test/collect'

describe('createRumReporter', () => {
  it('sends a sanitised payload when enabled and allowed', () => {
    const send = vi.fn<(endpoint: string, payload: RumPayload) => boolean>(() => true)
    const reporter = createRumReporter({ endpoint, route: '/p/:folderName', random: () => 0, send })

    reporter.report('LCP', { value: 1.23456, rating: 'good', attribution: 'img#hero' })

    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][1]).toMatchObject({ metric: 'LCP', route: '/p/:folderName', value: 1.235, attribution: 'img#hero' })
  })

  it('sends nothing while consent is withheld, and resumes when it is granted', () => {
    const send = vi.fn(() => true)
    let allowed = false
    const reporter = createRumReporter({ endpoint, route: '/', random: () => 0, send, canSend: () => allowed })

    reporter.report('CLS', { value: 0.1 })
    expect(send).not.toHaveBeenCalled()

    allowed = true
    reporter.report('CLS', { value: 0.1 })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('never sends when disabled, even if allowed', () => {
    const send = vi.fn(() => true)
    const reporter = createRumReporter({ endpoint: '', route: '/', send, canSend: () => true })

    reporter.report('INP', { value: 40 })

    expect(reporter.enabled).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('sanitizeAttribution', () => {
  it('strips characters that could carry identifiers', () => {
    expect(sanitizeAttribution('div#a b/c?x=1')).toBe('div#abcx1')
    expect(sanitizeAttribution('')).toBeUndefined()
  })
})

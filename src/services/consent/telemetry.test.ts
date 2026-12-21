import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initRum } from '../rum/rum'
import { refreshConsent, setConsentChoices } from './consent'
import { resetConsentedRumForTests, startConsentedRum } from './telemetry'

vi.mock('../rum/rum', () => ({ initRum: vi.fn(() => null) }))

const options = { endpoint: 'https://rum.example.test/collect', route: '/', sampleRate: 1 }

describe('startConsentedRum', () => {
  beforeEach(() => {
    localStorage.clear()
    refreshConsent()
    resetConsentedRumForTests()
    vi.mocked(initRum).mockClear()
  })

  afterEach(() => {
    refreshConsent()
  })

  it('does not load or start RUM before performance consent', () => {
    expect(startConsentedRum(options)).toBeNull()
    expect(initRum).not.toHaveBeenCalled()
  })

  it('does not start RUM without an endpoint, even with consent', () => {
    setConsentChoices({ performance: true })

    expect(startConsentedRum({ ...options, endpoint: '' })).toBeNull()
    expect(initRum).not.toHaveBeenCalled()
  })

  it('starts RUM once consent is granted and gates every beacon on live consent', () => {
    setConsentChoices({ performance: true })

    startConsentedRum(options)
    expect(initRum).toHaveBeenCalledTimes(1)
    const { canSend } = vi.mocked(initRum).mock.calls[0][0]
    expect(canSend?.()).toBe(true)

    setConsentChoices({ performance: false })
    expect(canSend?.()).toBe(false)
  })

  it('starts at most once per page load', () => {
    setConsentChoices({ performance: true })

    startConsentedRum(options)
    startConsentedRum(options)

    expect(initRum).toHaveBeenCalledTimes(1)
  })
})

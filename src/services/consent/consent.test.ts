import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getConsentSnapshot,
  hasOptOutSignal,
  isConsentGranted,
  refreshConsent,
  setConsentChoices,
  subscribeToConsent,
} from './consent'

const CONSENT_KEY = 'folder.consent'

const setNavigatorFlag = (name: 'globalPrivacyControl' | 'doNotTrack', value: unknown) => {
  Object.defineProperty(navigator, name, { configurable: true, value })
}

describe('consent state', () => {
  beforeEach(() => {
    localStorage.clear()
    refreshConsent()
  })

  afterEach(() => {
    delete (navigator as { globalPrivacyControl?: unknown }).globalPrivacyControl
    setNavigatorFlag('doNotTrack', null)
    refreshConsent()
  })

  it('denies optional categories until the user decides, and always allows essential', () => {
    expect(getConsentSnapshot()).toMatchObject({ decided: false, optOutSignal: false })
    expect(isConsentGranted('essential')).toBe(true)
    expect(isConsentGranted('performance')).toBe(false)
    expect(isConsentGranted('errors')).toBe(false)
  })

  it('grants a category, keeps other choices, and persists a versioned envelope', () => {
    setConsentChoices({ performance: true })

    expect(isConsentGranted('performance')).toBe(true)
    expect(isConsentGranted('errors')).toBe(false)
    expect(getConsentSnapshot().decided).toBe(true)
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null')).toEqual({
      v: 1,
      data: { errors: false, performance: true },
    })
  })

  it('revokes immediately and notifies subscribers, without a reload', () => {
    setConsentChoices({ performance: true })
    const listener = vi.fn()
    const unsubscribe = subscribeToConsent(listener)

    setConsentChoices({ performance: false })

    expect(isConsentGranted('performance')).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    setConsentChoices({ errors: true })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('ignores a corrupt stored payload and treats the user as undecided', () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: 1, data: { performance: 'yes' } }))
    refreshConsent()

    expect(getConsentSnapshot().decided).toBe(false)
    expect(isConsentGranted('performance')).toBe(false)
  })

  it('treats Global Privacy Control as an opt-out that overrides stored consent', () => {
    setConsentChoices({ errors: true, performance: true })
    setNavigatorFlag('globalPrivacyControl', true)
    refreshConsent()

    expect(getConsentSnapshot().optOutSignal).toBe(true)
    expect(isConsentGranted('performance')).toBe(false)
    expect(isConsentGranted('errors')).toBe(false)
    expect(isConsentGranted('essential')).toBe(true)
  })

  it('treats Do Not Track as an opt-out', () => {
    setNavigatorFlag('doNotTrack', '1')
    refreshConsent()

    expect(isConsentGranted('performance')).toBe(false)
  })
})

describe('hasOptOutSignal', () => {
  it('is false when neither signal is present or no navigator exists', () => {
    expect(hasOptOutSignal({ doNotTrack: 'unspecified' })).toBe(false)
    expect(hasOptOutSignal(undefined)).toBe(false)
  })

  it('is true for GPC or DNT', () => {
    expect(hasOptOutSignal({ globalPrivacyControl: true })).toBe(true)
    expect(hasOptOutSignal({ doNotTrack: '1' })).toBe(true)
  })
})

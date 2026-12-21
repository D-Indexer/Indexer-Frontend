import { afterEach, expect, vi } from 'vitest'

/** Fails the test that leaves fake timers installed, so the next test cannot inherit them. */
const assertNoFakeTimers = () => {
  expect(vi.isFakeTimers(), 'test leaked fake timers: call vi.useRealTimers() before it ends').toBe(false)
}

/** Fails the test that leaves a mocked system time behind. */
const assertNoStubbedGlobals = () => {
  expect(vi.getMockedSystemTime(), 'test leaked a mocked system time: call vi.useRealTimers()').toBeNull()
}

afterEach(() => {
  assertNoFakeTimers()
  assertNoStubbedGlobals()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

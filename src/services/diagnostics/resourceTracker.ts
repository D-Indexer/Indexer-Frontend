/**
 * Dev-only tracker for long-lived resources (timers, listeners, subscriptions). It wraps the
 * global timer/listener APIs so every active resource is counted, and exposes a snapshot on
 * `window.__indexerResources` for the debug panel and the Playwright leak test.
 */

export interface ResourceSnapshot {
  intervals: number
  listeners: number
  subscriptions: number
  timeouts: number
}

type TimerHandle = ReturnType<typeof setTimeout>

const activeTimeouts = new Set<TimerHandle>()
const activeIntervals = new Set<ReturnType<typeof setInterval>>()
const activeListeners = new Set<string>()
const activeSubscriptions = new Set<symbol>()

let installed = false

const listenerKey = (target: EventTarget, type: string, listener: EventListenerOrEventListenerObject) =>
  `${type}:${typeof listener === 'function' ? listener.name || 'fn' : 'obj'}`

/** Registers a subscription (e.g. a store or event-bus listener); returns its disposer. */
export const trackSubscription = (): (() => void) => {
  const token = Symbol('subscription')
  activeSubscriptions.add(token)
  return () => {
    activeSubscriptions.delete(token)
  }
}

export const resourceSnapshot = (): ResourceSnapshot => ({
  intervals: activeIntervals.size,
  listeners: activeListeners.size,
  subscriptions: activeSubscriptions.size,
  timeouts: activeTimeouts.size,
})

/** Installs the counters once; safe to call repeatedly. No-op outside a browser. */
export const installResourceTracker = (): void => {
  if (installed || typeof window === 'undefined') return
  installed = true

  const nativeSetTimeout = window.setTimeout.bind(window)
  const nativeClearTimeout = window.clearTimeout.bind(window)
  const nativeSetInterval = window.setInterval.bind(window)
  const nativeClearInterval = window.clearInterval.bind(window)

  window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    const handle = nativeSetTimeout(
      (...callbackArgs: unknown[]) => {
        activeTimeouts.delete(handle)
        if (typeof handler === 'function') (handler as (...a: unknown[]) => void)(...callbackArgs)
      },
      timeout,
      ...args,
    )
    activeTimeouts.add(handle)
    return handle
  }) as typeof window.setTimeout

  window.clearTimeout = ((handle?: TimerHandle) => {
    if (handle !== undefined) activeTimeouts.delete(handle)
    nativeClearTimeout(handle)
  }) as typeof window.clearTimeout

  window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    const handle = nativeSetInterval(handler, timeout, ...args)
    activeIntervals.add(handle)
    return handle
  }) as typeof window.setInterval

  window.clearInterval = ((handle?: ReturnType<typeof setInterval>) => {
    if (handle !== undefined) activeIntervals.delete(handle)
    nativeClearInterval(handle)
  }) as typeof window.clearInterval

  const nativeAdd = EventTarget.prototype.addEventListener
  const nativeRemove = EventTarget.prototype.removeEventListener

  EventTarget.prototype.addEventListener = function addEventListener(
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (listener) activeListeners.add(listenerKey(this, type, listener))
    return nativeAdd.call(this, type, listener, options)
  }

  EventTarget.prototype.removeEventListener = function removeEventListener(
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    if (listener) activeListeners.delete(listenerKey(this, type, listener))
    return nativeRemove.call(this, type, listener, options)
  }

  ;(window as unknown as { __indexerResources?: () => ResourceSnapshot }).__indexerResources = resourceSnapshot
}

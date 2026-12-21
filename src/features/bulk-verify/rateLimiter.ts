export interface RateLimiterOptions {
  /** Maximum number of call starts per second. */
  perSecond: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Spaces call starts evenly so no more than `perSecond` start per second. Each caller reserves
 * its start slot synchronously, so concurrent workers share one schedule.
 */
export const createRateLimiter = ({ perSecond, now = () => Date.now(), sleep = defaultSleep }: RateLimiterOptions) => {
  if (!(perSecond > 0)) throw new Error('perSecond must be a positive number.')
  const intervalMs = 1000 / perSecond
  let nextSlotAt = 0

  return async (): Promise<void> => {
    const slotAt = Math.max(now(), nextSlotAt)
    nextSlotAt = slotAt + intervalMs
    const wait = slotAt - now()
    if (wait > 0) await sleep(wait)
  }
}

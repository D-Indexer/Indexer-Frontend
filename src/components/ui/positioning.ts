export type Placement = 'top' | 'bottom' | 'left' | 'right'

export interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export interface PositionOptions {
  /** Gap in px between the anchor and the floating element. */
  offset?: number
  /** Minimum distance in px kept from the viewport edges. */
  padding?: number
}

export interface Position {
  top: number
  left: number
  /** Placement actually used after flipping to stay inside the viewport. */
  placement: Placement
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

/**
 * Collision-aware positioning for a floating element anchored to a reference rect.
 * Flips to the opposite side when the preferred placement overflows the viewport and
 * clamps the result inside the viewport with `padding` inset.
 */
export const computePosition = (
  anchor: Rect,
  floating: { width: number; height: number },
  preferred: Placement,
  viewport: { width: number; height: number },
  { offset = 8, padding = 8 }: PositionOptions = {},
): Position => {
  const fits = (placement: Placement) => {
    switch (placement) {
      case 'top':
        return anchor.top - floating.height - offset >= padding
      case 'bottom':
        return anchor.top + anchor.height + floating.height + offset <= viewport.height - padding
      case 'left':
        return anchor.left - floating.width - offset >= padding
      case 'right':
        return anchor.left + anchor.width + floating.width + offset <= viewport.width - padding
    }
  }

  const opposite: Record<Placement, Placement> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
  }

  const placement = fits(preferred) || !fits(opposite[preferred]) ? preferred : opposite[preferred]

  let top: number
  let left: number
  switch (placement) {
    case 'top':
      top = anchor.top - floating.height - offset
      left = anchor.left + anchor.width / 2 - floating.width / 2
      break
    case 'bottom':
      top = anchor.top + anchor.height + offset
      left = anchor.left + anchor.width / 2 - floating.width / 2
      break
    case 'left':
      top = anchor.top + anchor.height / 2 - floating.height / 2
      left = anchor.left - floating.width - offset
      break
    case 'right':
      top = anchor.top + anchor.height / 2 - floating.height / 2
      left = anchor.left + anchor.width + offset
      break
  }

  return {
    placement,
    top: clamp(top, padding, viewport.height - floating.height - padding),
    left: clamp(left, padding, viewport.width - floating.width - padding),
  }
}

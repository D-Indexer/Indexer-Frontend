/**
 * Helpers for the owner-chosen order of portfolio sections (`section_order`).
 *
 * `sections` is a map, so its key order is not a reliable carrier of order (canonicalisation sorts keys);
 * the explicit array is the source of truth. Keys missing from the array keep their original relative order
 * and follow the listed ones, so templates fall back to their default order when `section_order` is absent.
 */

/** Returns `keys` ordered by `order`: listed keys first (in `order`'s sequence), then unlisted keys in `keys` order. */
export const orderSectionKeys = (keys: readonly string[], order: readonly string[] = []): string[] => {
  const available = new Set(keys)
  const listed = order.filter((key, index) => available.has(key) && order.indexOf(key) === index)
  const listedSet = new Set(listed)
  return [...listed, ...keys.filter((key) => !listedSet.has(key))]
}

/** A valid `section_order` lists only known section keys, each at most once. */
export const isValidSectionOrder = (order: unknown, keys: readonly string[]): order is string[] => {
  if (!Array.isArray(order)) return false
  const known = new Set(keys)
  const seen = new Set<string>()
  for (const key of order) {
    if (typeof key !== 'string' || !known.has(key) || seen.has(key)) return false
    seen.add(key)
  }
  return true
}

/** Returns a copy of `order` with the item at `index` moved by `delta` places; out-of-range moves are no-ops. */
export const moveSectionKey = (order: readonly string[], index: number, delta: -1 | 1): string[] => {
  const target = index + delta
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) return [...order]
  const next = [...order]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

/** Section entries of a portfolio in display order. */
export const orderSectionEntries = (
  sections: Record<string, string>,
  order: readonly string[] | undefined,
): Array<[string, string]> => orderSectionKeys(Object.keys(sections), order).map((key) => [key, sections[key]])

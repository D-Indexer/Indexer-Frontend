/**
 * Soroban `getEvents` cursor handling across the RPC event-retention window.
 *
 * A persisted cursor is only meaningful for the provider that produced it: cursors are keyed by
 * provider identity and reset on pool failover. When the provider's `oldestLedger` has moved past
 * the cursor's ledger, the stream is marked `gap-detected` and the caller resynchronises from
 * authoritative contract state instead of replaying events. Event ids are deduplicated so a
 * reconnect never processes the same event twice.
 */

import { createStorageEntry } from '@/services/storage/storage'

export type EventStreamStatus = 'idle' | 'streaming' | 'gap-detected'

export interface PersistedCursor {
  /** Provider identity (RPC URL) that issued the cursor. */
  provider: string
  cursor: string
  /** Ledger the cursor was last advanced to, used to detect retention gaps. */
  ledger: number
}

export interface EventStreamState {
  status: EventStreamStatus
  cursor: PersistedCursor | null
  /** Event ids already processed, bounded to the most recent entries. */
  seenEventIds: string[]
}

export interface RpcEvent {
  id: string
  ledger: number
  topic: string
  data: Record<string, unknown>
}

export interface EventPage {
  events: RpcEvent[]
  cursor: string
  latestLedger: number
  oldestLedger: number
}

export interface EventStreamOptions {
  /** Provider identity of the currently selected pool member. */
  provider: string
  /** Fetches one page of events from the provider, starting at `cursor` when given. */
  fetchEvents: (cursor: string | null) => Promise<EventPage>
  /** Refetches authoritative contract state after a retention gap. */
  resyncState: () => Promise<void>
  /** Invalidates ledger-scoped read caches before resynchronising. */
  invalidateCaches: () => void
  /** Called for each event that has not been processed before. */
  onEvent?: (event: RpcEvent) => void
  /** Maximum number of processed event ids retained for idempotency. */
  maxSeenEventIds?: number
}

const DEFAULT_MAX_SEEN_EVENT_IDS = 500

const cursorEntry = createStorageEntry<PersistedCursor>('soroban.eventCursor', {
  version: 1,
  validate: (value): value is PersistedCursor =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PersistedCursor).provider === 'string' &&
    typeof (value as PersistedCursor).cursor === 'string' &&
    typeof (value as PersistedCursor).ledger === 'number',
})

export const readPersistedCursor = (): PersistedCursor | null => cursorEntry.read()
export const clearPersistedCursor = (): void => cursorEntry.clear()

export const createEventStream = (options: EventStreamOptions) => {
  const maxSeen = options.maxSeenEventIds ?? DEFAULT_MAX_SEEN_EVENT_IDS
  let provider = options.provider
  const seen = new Set<string>()
  let state: EventStreamState = { status: 'idle', cursor: null, seenEventIds: [] }

  const remember = (id: string) => {
    seen.add(id)
    state.seenEventIds.push(id)
    while (state.seenEventIds.length > maxSeen) {
      const oldest = state.seenEventIds.shift()
      if (oldest !== undefined) seen.delete(oldest)
    }
  }

  /** Loads the persisted cursor, discarding it when it belongs to a different provider. */
  const loadCursor = (): PersistedCursor | null => {
    const persisted = readPersistedCursor()
    if (!persisted) return null
    if (persisted.provider !== options.provider) {
      // Pool failover: the cursor is provider-scoped, so it cannot be resumed here.
      clearPersistedCursor()
      return null
    }
    return persisted
  }

  /** Resets the cursor after a pool failover so the next poll starts from the new provider. */
  const resetForProvider = (provider: string) => {
    options.provider = provider
    clearPersistedCursor()
    state = { ...state, cursor: null, status: 'idle' }
  }

  const resync = async () => {
    state = { ...state, status: 'gap-detected' }
    options.invalidateCaches()
    await options.resyncState()
    state = { ...state, status: 'streaming', cursor: null }
  }

  /** Polls one page, detecting retention gaps and deduplicating events by id. */
  const poll = async (): Promise<EventStreamState> => {
    const cursor = state.cursor ?? loadCursor()
    const page = await options.fetchEvents(cursor?.cursor ?? null)

    if (cursor && page.oldestLedger > cursor.ledger) {
      await resync()
      return state
    }

    for (const event of page.events) {
      if (seen.has(event.id)) continue
      remember(event.id)
      options.onEvent?.(event)
    }

    const next: PersistedCursor = { provider: options.provider, cursor: page.cursor, ledger: page.latestLedger }
    cursorEntry.write(next)
    state = { ...state, status: 'streaming', cursor: next }
    return state
  }

  return {
    getState: () => state,
    poll,
    resetForProvider,
    resync,
  }
}

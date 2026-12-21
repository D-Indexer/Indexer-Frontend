# #343 Soroban RPC event-retention window

## Built
- `src/services/stellar/eventStream.ts`: provider-keyed persisted cursor (`soroban.eventCursor`),
  retention-gap detection (`oldestLedger > cursor.ledger` → `gap-detected` → cache invalidation +
  authoritative state resync), cursor reset on pool failover, and event-id deduplication.

## Remaining
1. Wire `createEventStream` into the dashboard data layer that owns the `getEvents` query
   (`src/features/transactions/hooks/useContractEvents.ts` / `src/services/stellar/stellarService.ts`):
   pass the active pool provider URL, `fetchEvents` calling `server.getEvents`, `resyncState`
   refetching contract state, and `invalidateCaches` calling `readCache` invalidation.
2. Call `resetForProvider(nextUrl)` from the RPC pool failover path in `src/services/stellar/rpcPool.ts`
   so a failover resets the persisted cursor.
3. Unit tests: stale cursor → gap detected → state refetched; cursor reset on failover; no duplicate
   event processing across reconnects.

## Done when
- A stale cursor triggers `gap-detected`, invalidates caches and refetches state.
- Failover resets the persisted cursor.
- Replayed events are ignored by id.

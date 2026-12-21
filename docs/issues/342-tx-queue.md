# #342 Serialize writes per account with an in-tab transaction queue

## Built
- `src/services/stellar/txQueue.ts`: per-address FIFO queue (`enqueueTx`, `queueLength`,
  `resetTxQueues`, `TxQueueCancelledError`). Jobs run one at a time per address, each receiving a
  fresh `Account` loaded right before it runs; queued jobs can be cancelled via `AbortSignal`
  before they start.

## Remaining
1. `src/services/stellar/stellarService.ts`: split `invoke` so the account load happens inside the
   queued task (accept an `Account` or a loader) and route writes through `enqueueTx`.
2. `src/features/transactions/hooks/useContractTx.ts`: replace the `running` ref guard with
   `enqueueTx`, expose `queuePosition` and `cancel` in `ContractTxState`, and pass the caller's
   `AbortSignal` through.
3. `src/features/transactions/components/TxStepper.tsx`: accept `queuePosition?: number` and render
   "Queued (position N)" with a cancel button.
4. Integration test with a recorded RPC: two concurrent writes from the same tab both succeed;
   a queued job cancelled before signing never signs.

## Done when
- Two concurrent writes from one tab both succeed against a recorded RPC.
- A queued job can be cancelled before signing.
- The UI shows queue position.

# Transaction lifecycle

Contract writes run through a pure state machine in `src/features/transactions/txMachine.ts`. `useContractTx` sends it events; components only read the resulting `stage`. Events that are not valid in the current state are ignored and return the same state object, so late callbacks from an aborted or finished run cannot move the UI backwards.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> preparing: START
    done --> preparing: START
    failed --> preparing: START
    conflict --> preparing: START

    preparing --> uploading: STAGE uploading
    uploading --> preparing: STAGE preparing
    preparing --> signing: STAGE signing
    signing --> submitting: STAGE submitting
    submitting --> confirming: STAGE confirming

    preparing --> conflict: CONFLICT
    preparing --> done: SUCCESS
    uploading --> done: SUCCESS
    signing --> done: SUCCESS
    submitting --> done: SUCCESS
    confirming --> done: SUCCESS

    preparing --> failed: FAIL
    uploading --> failed: FAIL
    signing --> failed: FAIL
    submitting --> failed: FAIL
    confirming --> failed: FAIL

    done --> idle: RESET
    failed --> idle: RESET
    conflict --> idle: RESET
    preparing --> idle: RESET
    uploading --> idle: RESET
    signing --> idle: RESET
    submitting --> idle: RESET
    confirming --> idle: RESET
```

Rules:

- `START` is accepted only when no run is in flight (`busy` is false). The hook also guards with a ref.
- `CONFLICT` is accepted only from `preparing`, when the on-chain CID no longer matches the editor's base.
- `SUCCESS` and `FAIL` are accepted from any in-flight state. `SUCCESS` stores the hash; `FAIL` stores the message and the hash if one was submitted.
- `RESET` returns to `idle` from any state.

The transition table is covered exhaustively (every state × every event) by `txMachine.test.ts`.

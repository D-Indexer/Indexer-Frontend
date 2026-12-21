import type { PreparedTransactionDetails, TxStage } from '@/services/stellar/stellarService'

/**
 * Lifecycle of one contract write. The machine is a pure reducer: `transitionTx(state, event)` returns
 * the next state, or the same object when the event is not valid in the current state (ignored).
 * Stale events from an aborted or finished flow therefore cannot move the UI backwards or past a
 * terminal state. Diagram and rules: `docs/transaction-lifecycle.md`.
 */
export type FlowStage = 'idle' | 'uploading' | TxStage | 'done' | 'failed' | 'conflict'

export interface ContractTxState {
  /** On-chain CID that replaced the editor's base while it was open; set when `stage` is 'conflict'. */
  conflict: string | null
  error: string | null
  /** Hash of a submitted transaction, also set when it failed or is still pending. */
  hash: string | null
  /** Contract method being called, shown with the contract identity before signing. */
  method: string | null
  stage: FlowStage
  prepared: PreparedTransactionDetails | null
}

export type TxEvent =
  | { type: 'START' }
  | { type: 'CONFLICT'; onChainCid: string }
  | { type: 'STAGE'; stage: 'uploading' | TxStage }
  | { type: 'SUCCESS'; hash: string }
  | { type: 'FAIL'; error: string; hash: string | null }
  | { type: 'RESET' }

export const initialTxState: ContractTxState = { conflict: null, error: null, hash: null, method: null, stage: 'idle', prepared: null }

/** Stages in which a write is in flight; these block a new run and make the flow `busy`. */
export const activeStages: readonly FlowStage[] = ['preparing', 'uploading', 'signing', 'submitting', 'confirming']

/** Allowed forward `STAGE` moves. `preparing → preparing` is not listed: invoke re-reports it after an upload. */
const stageMoves: Partial<Record<FlowStage, readonly FlowStage[]>> = {
  preparing: ['uploading', 'signing'],
  uploading: ['preparing'],
  signing: ['submitting'],
  submitting: ['confirming'],
}

export const isBusyStage = (stage: FlowStage): boolean => activeStages.includes(stage)

/** Returns the next state for `event`, or `state` itself when the event is ignored in that state. */
export const transitionTx = (state: ContractTxState, event: TxEvent): ContractTxState => {
  switch (event.type) {
    case 'START':
      return isBusyStage(state.stage) ? state : { ...initialTxState, stage: 'preparing' }
    case 'CONFLICT':
      return state.stage === 'preparing' ? { ...initialTxState, conflict: event.onChainCid, stage: 'conflict' } : state
    case 'STAGE':
      return stageMoves[state.stage]?.includes(event.stage) ? { ...state, stage: event.stage } : state
    case 'SUCCESS':
      return isBusyStage(state.stage) ? { ...state, error: null, hash: event.hash, stage: 'done' } : state
    case 'FAIL':
      return isBusyStage(state.stage) ? { ...state, error: event.error, hash: event.hash, stage: 'failed' } : state
    case 'RESET':
      return state.stage === 'idle' ? state : initialTxState
  }
}

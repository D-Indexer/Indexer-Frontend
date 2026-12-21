import { useCallback, useReducer, useRef } from 'react'
import { freighterWallet, toApiError } from '@/services'
import { stellarService, TransactionError, type FolderWrite, type TxResult } from '@/services/stellar/stellarService'
import { useWalletStore } from '@/store'
import { useActivityStore } from '../activityStore'
import { emit } from '../events'
import { initialTxState, isBusyStage, transitionTx } from '../txMachine'

export type { ContractTxState, FlowStage } from '../txMachine'

export interface RunOptions {
  /** CID the editor was opened from; the run stops with a `conflict` stage if the on-chain CID moved on. */
  baseCid?: string
}

/** Maps a confirmed contract write to its typed domain event. */
const emitConfirmedWrite = (owner: string, write: FolderWrite, result: TxResult) => {
  const base = { hash: result.hash, ledger: result.ledger, owner }
  switch (write.method) {
    case 'claim_folder':
      emit('folder.claimed', { ...base, folderName: write.folderName })
      break
    case 'mint_portfolio':
      emit('portfolio.minted', { ...base, templateId: write.templateId, ipfsCid: write.ipfsCid })
      break
    case 'update_portfolio':
      emit('portfolio.updated', { ...base, ipfsCid: write.ipfsCid })
      break
  }
}

/**
 * Runs one Folder contract write with Freighter as signer. `prepare` can do async work first
 * (e.g. the IPFS upload) and returns the write to send. Stage changes go through the pure
 * transition table in `txMachine.ts`; this hook only sends it events.
 * Serializes writes per owner across browser tabs using the Web Locks API (`navigator.locks`).
 */
export const useContractTx = () => {
  const [state, dispatch] = useReducer(transitionTx, initialTxState)
  const running = useRef(false)
  const addActivity = useActivityStore((s) => s.addActivity)
  const updateActivity = useActivityStore((s) => s.updateActivity)

  const run = useCallback(async (
      owner: string,
      prepare: (setUploading: () => void) => Promise<FolderWrite>,
      options: RunOptions = {},
    ): Promise<TxResult | null> => {
    const execute = async (): Promise<TxResult | null> => {
      const initialWallet = useWalletStore.getState()
      const controller = new AbortController()
      const unsubscribe = useWalletStore.subscribe((current) => {
        if (current.address !== initialWallet.address || current.networkPassphrase !== initialWallet.networkPassphrase) controller.abort()
      })
      let activityId: string | null = null
      dispatch({ type: 'START' })
      try {
        if (options.baseCid) {
          const current = await stellarService.getOnChainPortfolio(owner)
          if (current && current.ipfsCid !== options.baseCid) {
            dispatch({ type: 'CONFLICT', onChainCid: current.ipfsCid })
            return null
          }
        }
        const write = await prepare(() => dispatch({ type: 'STAGE', stage: 'uploading' }))
        activityId = addActivity({
          address: owner,
          method: write.method,
          status: 'pending',
          hash: null,
        })

        const result = await stellarService.invoke(owner, write, freighterWallet.signTransaction, (stage) => dispatch({ type: 'STAGE', stage }), controller.signal)
        dispatch({ type: 'SUCCESS', hash: result.hash })
        emitConfirmedWrite(owner, write, result)
        return result
      } catch (error) {
        const hash = error instanceof TransactionError ? (error.options.hash ?? null) : null
        const message = toApiError(error).message
        dispatch({ type: 'FAIL', error: message, hash })
        if (activityId) {
          updateActivity(activityId, owner, { status: 'failed', hash, error: message })
        }
        return null
      } finally {
        unsubscribe()
      }
    }

    if (running.current) return null
    running.current = true
    try {
      const locks = navigator.locks
      if (!locks) return await execute()
      return await locks.request(`folder-write:${owner}`, { ifAvailable: true }, (lock) => {
        if (lock) return execute()
        dispatch({ type: 'START' })
        dispatch({ type: 'FAIL', error: 'Another tab is already sending a transaction. Please wait for it to finish.', hash: null })
        return null
      })
    } finally {
      running.current = false
    }
  }, [addActivity, updateActivity])

  const reset = useCallback(() => dispatch({ type: 'RESET' }), [])

  return { ...state, busy: isBusyStage(state.stage), reset, run }
}

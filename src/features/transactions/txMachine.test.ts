import { describe, expect, it } from 'vitest'
import { initialTxState, transitionTx, type ContractTxState, type FlowStage, type TxEvent } from './txMachine'

const events: { name: string; event: TxEvent }[] = [
  { name: 'START', event: { type: 'START' } },
  { name: 'CONFLICT', event: { type: 'CONFLICT', onChainCid: 'bafy-other' } },
  { name: 'STAGE uploading', event: { type: 'STAGE', stage: 'uploading' } },
  { name: 'STAGE preparing', event: { type: 'STAGE', stage: 'preparing' } },
  { name: 'STAGE signing', event: { type: 'STAGE', stage: 'signing' } },
  { name: 'STAGE submitting', event: { type: 'STAGE', stage: 'submitting' } },
  { name: 'STAGE confirming', event: { type: 'STAGE', stage: 'confirming' } },
  { name: 'SUCCESS', event: { type: 'SUCCESS', hash: 'tx-hash' } },
  { name: 'FAIL', event: { type: 'FAIL', error: 'boom', hash: null } },
  { name: 'RESET', event: { type: 'RESET' } },
]

/** Expected next stage per event (columns follow `events`), or `ignored` when the state must not change. */
const I = 'ignored' as const
const expected: Record<FlowStage, (FlowStage | typeof I)[]> = {
  //            START        CONFLICT    up         prep       sign       submit     confirm    SUCCESS    FAIL       RESET
  idle:       ['preparing', I,          I,         I,         I,         I,         I,         I,         I,         I],
  preparing:  [I,           'conflict', 'uploading', I,        'signing', I,         I,         'done',    'failed',  'idle'],
  uploading:  [I,           I,          I,         'preparing', I,       I,         I,         'done',    'failed',  'idle'],
  signing:    [I,           I,          I,         I,         I,         'submitting', I,       'done',    'failed',  'idle'],
  submitting: [I,           I,          I,         I,         I,         I,         'confirming', 'done',    'failed',  'idle'],
  confirming: [I,           I,          I,         I,         I,         I,         I,         'done',    'failed',  'idle'],
  done:       ['preparing', I,          I,         I,         I,         I,         I,         I,         I,         'idle'],
  failed:     ['preparing', I,          I,         I,         I,         I,         I,         I,         I,         'idle'],
  conflict:   ['preparing', I,          I,         I,         I,         I,         I,         I,         I,         'idle'],
}

const stateAt = (stage: FlowStage): ContractTxState => ({ ...initialTxState, stage })

describe('transaction lifecycle transition table', () => {
  it('lists every FlowStage exactly once', () => {
    expect(Object.keys(expected).sort()).toEqual(
      ['idle', 'uploading', 'preparing', 'signing', 'submitting', 'confirming', 'done', 'failed', 'conflict'].sort(),
    )
  })

  for (const [stage, row] of Object.entries(expected) as [FlowStage, (FlowStage | typeof I)[]][]) {
    it.each(events.map(({ name, event }, index) => ({ name, event, want: row[index] })))(
      `from ${stage}: $name → $want`,
      ({ event, want }) => {
        const state = stateAt(stage)
        const next = transitionTx(state, event)
        if (want === I) {
          expect(next).toBe(state)
        } else {
          expect(next.stage).toBe(want)
        }
      },
    )
  }
})

describe('transaction lifecycle context', () => {
  it('START clears previous error, hash and conflict', () => {
    const failed: ContractTxState = { ...initialTxState, stage: 'failed', error: 'boom', hash: 'h', conflict: 'c' }
    expect(transitionTx(failed, { type: 'START' })).toEqual({ ...initialTxState, stage: 'preparing' })
  })

  it('CONFLICT records the on-chain CID', () => {
    const next = transitionTx(stateAt('preparing'), { type: 'CONFLICT', onChainCid: 'bafy-other' })
    expect(next).toMatchObject({ stage: 'conflict', conflict: 'bafy-other' })
  })

  it('SUCCESS stores the hash and clears the error', () => {
    const busy: ContractTxState = { ...stateAt('confirming'), error: 'old' }
    expect(transitionTx(busy, { type: 'SUCCESS', hash: 'tx-hash' })).toMatchObject({ stage: 'done', hash: 'tx-hash', error: null })
  })

  it('FAIL stores the message and hash', () => {
    expect(transitionTx(stateAt('signing'), { type: 'FAIL', error: 'nope', hash: 'h1' })).toMatchObject({
      stage: 'failed',
      error: 'nope',
      hash: 'h1',
    })
  })

  it('a stage event after failure cannot show a later stage', () => {
    const failed = transitionTx(stateAt('confirming'), { type: 'FAIL', error: 'x', hash: null })
    expect(transitionTx(failed, { type: 'STAGE', stage: 'confirming' }).stage).toBe('failed')
  })
})

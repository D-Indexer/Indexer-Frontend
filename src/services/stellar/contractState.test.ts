import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { decodeFolderEvent } from './contractState'

describe('Folder event decoder', () => {
  it('decodes only complete typed portfolio events', () => {
    expect(decodeFolderEvent('port_mint', { ipfsCid: 'bafk', templateId: 3 })).toEqual({ type: 'portfolio_minted', ipfsCid: 'bafk', templateId: 3 })
    expect(decodeFolderEvent('port_mint', { ipfsCid: 'bafk' })).toBeNull()
  })

  it('never throws on arbitrary topics and payloads; unknown topics decode to null (fast-check, #383)', () => {
    const knownTopics = ['folder_cl', 'port_mint', 'port_upd']
    const payload = fc.dictionary(fc.string({ unit: 'binary' }), fc.anything() as fc.Arbitrary<unknown>)
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: 'binary' }), fc.constantFrom(...knownTopics)), payload, (topic, data) => {
        let event: ReturnType<typeof decodeFolderEvent> | undefined
        expect(() => {
          event = decodeFolderEvent(topic, data)
        }).not.toThrow()
        if (!knownTopics.includes(topic)) expect(event).toBeNull()
        if (event?.type === 'portfolio_minted') expect(typeof event.templateId).toBe('number')
      }),
      { seed: 383 },
    )
  })
})

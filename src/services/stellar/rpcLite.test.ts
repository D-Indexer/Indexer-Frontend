import { describe, expect, it } from 'vitest'
import { createRpcLite } from './rpcLite'

const fakeFetch = (respond: (body: { method: string; params: unknown }) => unknown, status = 200) => {
  const calls: Array<{ url: string; body: { method: string; params: unknown } }> = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body))
    calls.push({ url, body })
    return new Response(JSON.stringify(respond(body)), { status })
  }) as typeof fetch
  return { fetchImpl, calls }
}

describe('createRpcLite', () => {
  it('posts JSON-RPC requests to the configured URL', async () => {
    const { fetchImpl, calls } = fakeFetch(() => ({ result: { id: 'x', protocolVersion: 22, sequence: 42 } }))
    const rpc = createRpcLite('https://rpc.example', { fetch: fetchImpl })

    expect(await rpc.getLatestLedger()).toEqual({ id: 'x', protocolVersion: 22, sequence: 42 })
    expect(calls[0].url).toBe('https://rpc.example')
    expect(calls[0].body.method).toBe('getLatestLedger')
  })

  it('returns the first simulation result XDR', async () => {
    const { fetchImpl, calls } = fakeFetch(() => ({ result: { latestLedger: 7, results: [{ xdr: 'AAAA' }] } }))
    const rpc = createRpcLite('https://rpc.example', { fetch: fetchImpl })

    const simulation = await rpc.simulateTransaction('ENV')
    expect(simulation).toEqual({ latestLedger: 7, resultXdr: 'AAAA', error: undefined, restorePreamble: undefined })
    expect(calls[0].body).toEqual({ method: 'simulateTransaction', params: { transaction: 'ENV' } })
  })

  it('surfaces simulation errors without throwing', async () => {
    const { fetchImpl } = fakeFetch(() => ({ result: { latestLedger: 7, error: 'HostError: boom' } }))
    const rpc = createRpcLite('https://rpc.example', { fetch: fetchImpl })

    const simulation = await rpc.simulateTransaction('ENV')
    expect(simulation.error).toBe('HostError: boom')
    expect(simulation.resultXdr).toBeUndefined()
  })

  it('defaults missing ledger entries to an empty list', async () => {
    const { fetchImpl, calls } = fakeFetch(() => ({ result: { latestLedger: 9 } }))
    const rpc = createRpcLite('https://rpc.example', { fetch: fetchImpl })

    expect(await rpc.getLedgerEntries(['KEY'])).toEqual({ entries: [], latestLedger: 9 })
    expect(calls[0].body).toEqual({ method: 'getLedgerEntries', params: { keys: ['KEY'] } })
  })

  it('throws on JSON-RPC errors and HTTP failures', async () => {
    const rpcError = createRpcLite('https://rpc.example', {
      fetch: fakeFetch(() => ({ error: { code: -32600, message: 'bad request' } })).fetchImpl,
    })
    await expect(rpcError.getLatestLedger()).rejects.toThrow('getLatestLedger: bad request')

    const httpError = createRpcLite('https://rpc.example', { fetch: fakeFetch(() => ({}), 503).fetchImpl })
    await expect(httpError.getLatestLedger()).rejects.toThrow('HTTP 503')
  })
})

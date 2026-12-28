import { rpc, scValToNative, xdr } from '@stellar/stellar-sdk'
import { env } from '@/config/env'
import { decodeFolderEvent } from '@/services/stellar/contractState'
import { ipfsService } from '@/services/ipfs/ipfsService'
import type { ExplorePortfolio, Folder, Portfolio, PortfolioContent, PortfolioPage, TemplateWithMetadata } from '@/types'
import type { FolderDataSource } from './types'

/**
 * Chain-only fallback for Explore: when the Indexer-Backend is unreachable, pages through
 * Soroban `getEvents` for `folder_cl`, `port_mint` and `port_upd` within the RPC retention
 * window, decodes them into ExplorePortfolio rows, and persists the mini-index plus cursor in
 * IndexedDB so incremental refreshes never duplicate rows.
 *
 * History is limited to the RPC retention window; the UI shows a banner saying so.
 */

const DB_NAME = 'folder-chain-index'
const STORE = 'state'
const STATE_KEY = 'explore'
const PAGE_SIZE = 100
const TOPICS = ['folder_cl', 'port_mint', 'port_upd']

interface ChainIndexState {
  rows: ExplorePortfolio[]
  cursor: string | null
  updatedAt: number
}

const emptyState = (): ChainIndexState => ({ rows: [], cursor: null, updatedAt: 0 })

const openDb = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    try {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })

const readState = async (): Promise<ChainIndexState> => {
  const db = await openDb()
  if (!db) return emptyState()
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(STATE_KEY)
      request.onsuccess = () => {
        const value = request.result as ChainIndexState | undefined
        resolve(value && Array.isArray(value.rows) ? value : emptyState())
      }
      request.onerror = () => resolve(emptyState())
    } catch {
      resolve(emptyState())
    }
  })
}

const writeState = async (state: ChainIndexState): Promise<void> => {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(state, STATE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

const topicName = (value: xdr.ScVal): string | null => {
  try {
    const native = scValToNative(value)
    return typeof native === 'string' ? native : null
  } catch {
    return null
  }
}

const dataRecord = (value: xdr.ScVal): Record<string, unknown> => {
  try {
    const native = scValToNative(value)
    return native && typeof native === 'object' ? (native as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const ledgerToIso = (ledger: number): string => new Date(ledger * 1000).toISOString()

export class ChainIndexDataSource implements FolderDataSource {
  readonly isDemo = false
  /** True when rows come from the chain-only fallback (limited history window). */
  readonly limitedHistory = true

  private server: rpc.Server | null = null
  private state: ChainIndexState | null = null

  private getServer(): rpc.Server {
    this.server ??= new rpc.Server(env.sorobanRpcUrl, { allowHttp: env.sorobanRpcUrl.startsWith('http://') })
    return this.server
  }

  private async loadState(): Promise<ChainIndexState> {
    if (!this.state) this.state = await readState()
    return this.state
  }

  /** Pages through getEvents from the stored cursor (or the retention window start) and merges rows. */
  private async sync(): Promise<ChainIndexState> {
    const state = await this.loadState()
    const server = this.getServer()
    let cursor = state.cursor
    const byOwner = new Map(state.rows.map((row) => [row.owner, row]))

    for (let page = 0; page < 20; page += 1) {
      const filters = [{ type: 'contract' as const, contractIds: [env.folderContractId], topics: [TOPICS.map((t) => xdr.ScVal.scvSymbol(t).toXDR('base64'))] }]
      const response = cursor
        ? await server.getEvents({ cursor, filters, limit: PAGE_SIZE })
        : await server.getEvents({ startLedger: await this.retentionStartLedger(server), filters, limit: PAGE_SIZE })

      for (const event of response.events ?? []) {
        const topic = event.topic?.[0] ? topicName(event.topic[0]) : null
        if (!topic) continue
        const decoded = decodeFolderEvent(topic, dataRecord(event.value))
        if (!decoded) continue
        const owner = event.topic?.[1] ? topicName(event.topic[1]) : null
        if (!owner) continue
        const at = ledgerToIso(event.ledger)
        const existing = byOwner.get(owner)
        if (decoded.type === 'folder_claimed') {
          byOwner.set(owner, {
            owner,
            folderName: decoded.folderName,
            templateId: existing?.templateId ?? 0,
            ipfsCid: existing?.ipfsCid ?? '',
            mintedAt: existing?.mintedAt ?? at,
            updatedAt: at,
          })
        } else if (decoded.type === 'portfolio_minted') {
          byOwner.set(owner, {
            owner,
            folderName: existing?.folderName ?? '',
            templateId: decoded.templateId,
            ipfsCid: decoded.ipfsCid,
            mintedAt: existing?.mintedAt ?? at,
            updatedAt: at,
          })
        } else if (decoded.type === 'portfolio_updated' && existing) {
          byOwner.set(owner, { ...existing, ipfsCid: decoded.ipfsCid, updatedAt: at })
        }
      }

      cursor = response.cursor ?? cursor
      if (!response.events?.length || response.events.length < PAGE_SIZE) break
    }

    const next: ChainIndexState = {
      rows: [...byOwner.values()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      cursor,
      updatedAt: Date.now(),
    }
    this.state = next
    await writeState(next)
    return next
  }

  private async retentionStartLedger(server: rpc.Server): Promise<number> {
    const latest = await server.getLatestLedger()
    const window = env.chainIndexRetentionLedgers
    return Math.max(latest.sequence - window, 1)
  }

  async listPortfolios(cursor: string | null, limit: number): Promise<PortfolioPage> {
    const state = await this.sync()
    const start = Math.max(Number(cursor) || 0, 0)
    const end = start + limit
    return {
      items: state.rows.slice(start, end),
      nextCursor: end < state.rows.length ? String(end) : null,
    }
  }

  async listTemplates(): Promise<TemplateWithMetadata[]> {
    return []
  }

  async getFolderByOwner(address: string): Promise<Folder | null> {
    const state = await this.loadState()
    const row = state.rows.find((item) => item.owner === address)
    if (!row) return null
    return { owner: row.owner, name: row.folderName, templateId: row.templateId, claimedAt: row.mintedAt, updatedAt: row.updatedAt }
  }

  async getFolderByName(name: string): Promise<Folder | null> {
    const state = await this.loadState()
    const row = state.rows.find((item) => item.folderName === name)
    if (!row) return null
    return { owner: row.owner, name: row.folderName, templateId: row.templateId, claimedAt: row.mintedAt, updatedAt: row.updatedAt }
  }

  async getPortfolio(owner: string): Promise<Portfolio | null> {
    const state = await this.loadState()
    const row = state.rows.find((item) => item.owner === owner)
    if (!row) return null
    return { owner: row.owner, templateId: row.templateId, ipfsCid: row.ipfsCid, mintedAt: row.mintedAt, updatedAt: row.updatedAt }
  }

  async getPortfolioContent(cid: string): Promise<PortfolioContent> {
    return ipfsService.fetchJson<PortfolioContent>(cid)
  }

  async verifyPortfolio(_owner: string): Promise<null> {
    return null
  }
}

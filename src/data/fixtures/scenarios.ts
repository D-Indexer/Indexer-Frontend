/**
 * Named demo-mode scenarios (VITE_DEMO_MODE=true only). Each scenario is a fixture set plus the
 * fake wallet state and fault settings QA needs to reproduce a state without a backend or testnet.
 * The same definitions are the single source for component and E2E tests.
 */
import type { Folder, Portfolio, PortfolioContent } from '@/types'
import { DEMO_PORTFOLIO_CID, demoFolder, demoPortfolio, demoPortfolioContent, demoTemplates } from './demo'

export type DemoScenarioId =
  | 'new-user'
  | 'unfunded'
  | 'name-taken'
  | 'minted'
  | 'archived-entry'
  | 'indexer-lag'
  | 'tampered-content'

export interface DemoScenario {
  id: DemoScenarioId
  label: string
  description: string
  /** Fake wallet address the scenario pretends is connected, or null for "no wallet". */
  walletAddress: string | null
  /** Whether the fake wallet holds testnet XLM (false shows the unfunded/friendbot state). */
  funded: boolean
  folder: Folder | null
  portfolio: Portfolio | null
  content: PortfolioContent | null
  /** Folder names that already exist, so claiming them fails with "name taken". */
  takenNames: string[]
  /** Simulated indexer lag: reads resolve to null for this many milliseconds. */
  indexerLagMs: number
  /** Simulated gateway tampering: the content served for the CID differs from the on-chain CID. */
  tampered: boolean
}

const DEMO_OWNER = demoFolder.owner

const base = {
  walletAddress: DEMO_OWNER,
  funded: true,
  folder: demoFolder,
  portfolio: demoPortfolio,
  content: demoPortfolioContent,
  takenNames: [demoFolder.name],
  indexerLagMs: 0,
  tampered: false,
} satisfies Omit<DemoScenario, 'id' | 'label' | 'description'>

export const demoScenarios: Record<DemoScenarioId, DemoScenario> = {
  'new-user': {
    ...base,
    id: 'new-user',
    label: 'New user',
    description: 'Connected wallet with no folder claimed yet.',
    folder: null,
    portfolio: null,
    content: null,
  },
  unfunded: {
    ...base,
    id: 'unfunded',
    label: 'Unfunded account',
    description: 'Connected wallet with no testnet XLM, so transactions cannot be sponsored.',
    funded: false,
    folder: null,
    portfolio: null,
    content: null,
  },
  'name-taken': {
    ...base,
    id: 'name-taken',
    label: 'Name taken',
    description: 'Claiming demo.folder fails because another owner already holds it.',
    folder: null,
    portfolio: null,
    content: null,
    takenNames: [demoFolder.name, 'ada.folder'],
  },
  minted: {
    ...base,
    id: 'minted',
    label: 'Minted portfolio',
    description: 'Folder claimed and portfolio NFT minted; the happy path.',
  },
  'archived-entry': {
    ...base,
    id: 'archived-entry',
    label: 'Archived entry',
    description: 'Portfolio exists but the indexer marked it archived, so it is read-only.',
    portfolio: { ...demoPortfolio },
  },
  'indexer-lag': {
    ...base,
    id: 'indexer-lag',
    label: 'Indexer lag',
    description: 'The chain has the folder but the indexer has not caught up yet.',
    folder: null,
    portfolio: null,
    content: null,
    indexerLagMs: 4_000,
  },
  'tampered-content': {
    ...base,
    id: 'tampered-content',
    label: 'Tampered content',
    description: 'The IPFS gateway serves content that does not match the on-chain CID.',
    tampered: true,
  },
}

export const demoScenarioIds = Object.keys(demoScenarios) as DemoScenarioId[]

export const isDemoScenarioId = (value: string | null | undefined): value is DemoScenarioId =>
  value !== null && value !== undefined && value in demoScenarios

/** The scenario selected by `?scenario=`, falling back to the default `minted` fixture set. */
export const resolveDemoScenario = (id: string | null | undefined): DemoScenario =>
  isDemoScenarioId(id) ? demoScenarios[id] : demoScenarios.minted

export const DEMO_SCENARIO_CID = DEMO_PORTFOLIO_CID
export { demoTemplates }

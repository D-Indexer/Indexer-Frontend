/**
 * Dev-only fault-injection layer (issue #407).
 *
 * Every entry point is guarded by `import.meta.env.DEV`, so bundlers drop the whole module
 * (and the toolbar that drives it) from production builds. Scenarios are persisted in
 * `sessionStorage` so a reload keeps the injected fault active.
 */

export type FaultTarget = 'http' | 'rpc' | 'ipfs'

export type FaultScenarioId =
  | 'off'
  | 'http-500'
  | 'http-404'
  | 'http-offline'
  | 'rpc-down'
  | 'ipfs-unreachable'
  | 'ipfs-bad-status'

export interface FaultScenario {
  id: FaultScenarioId
  label: string
  description: string
  target: FaultTarget
  /** HTTP status to return, or the status the IPFS gateway pretends to return. */
  status?: number
  /** Simulated latency before the fault is raised. */
  delayMs?: number
}

export const FAULT_SCENARIOS: FaultScenario[] = [
  { id: 'off', label: 'No faults', description: 'Pass every call through.', target: 'http' },
  {
    id: 'http-500',
    label: 'Backend 500',
    description: 'Every backend request fails with HTTP 500.',
    target: 'http',
    status: 500,
  },
  {
    id: 'http-404',
    label: 'Backend 404',
    description: 'Every backend request returns HTTP 404 (empty states).',
    target: 'http',
    status: 404,
  },
  {
    id: 'http-offline',
    label: 'Backend offline',
    description: 'Every backend request fails as if the network were down.',
    target: 'http',
  },
  {
    id: 'rpc-down',
    label: 'RPC down',
    description: 'Every Soroban RPC call fails, exercising failover and error states.',
    target: 'rpc',
  },
  {
    id: 'ipfs-unreachable',
    label: 'IPFS unreachable',
    description: 'IPFS gateway fetches fail as if the gateway were unreachable.',
    target: 'ipfs',
  },
  {
    id: 'ipfs-bad-status',
    label: 'IPFS 504',
    description: 'IPFS gateway fetches return HTTP 504.',
    target: 'ipfs',
    status: 504,
  },
]

const STORAGE_KEY = 'indexer-fault-scenario'

const isScenarioId = (value: unknown): value is FaultScenarioId =>
  typeof value === 'string' && FAULT_SCENARIOS.some((scenario) => scenario.id === value)

const readStored = (): FaultScenarioId => {
  if (!import.meta.env.DEV) return 'off'
  try {
    const stored = globalThis.sessionStorage?.getItem(STORAGE_KEY)
    return isScenarioId(stored) ? stored : 'off'
  } catch {
    return 'off'
  }
}

let active: FaultScenarioId = readStored()
const listeners = new Set<() => void>()

export const activeFaultScenario = (): FaultScenarioId => (import.meta.env.DEV ? active : 'off')

export const setFaultScenario = (id: FaultScenarioId) => {
  if (!import.meta.env.DEV) return
  active = id
  try {
    globalThis.sessionStorage?.setItem(STORAGE_KEY, id)
  } catch {
    /* storage unavailable: keep the in-memory value */
  }
  for (const listener of listeners) listener()
}

export const subscribeFaultScenario = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const scenarioFor = (target: FaultTarget): FaultScenario | undefined => {
  if (!import.meta.env.DEV) return undefined
  const scenario = FAULT_SCENARIOS.find((candidate) => candidate.id === active)
  if (!scenario || scenario.id === 'off' || scenario.target !== target) return undefined
  return scenario
}

/** Error raised by an injected fault; carries the HTTP status when the scenario has one. */
export class FaultError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'FaultError'
    this.status = status
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Throws the injected fault for `target`, if a scenario is active for it. */
export const injectFault = async (target: FaultTarget): Promise<void> => {
  const scenario = scenarioFor(target)
  if (!scenario) return
  if (scenario.delayMs) await wait(scenario.delayMs)
  throw new FaultError(`Injected fault: ${scenario.label}`, scenario.status)
}

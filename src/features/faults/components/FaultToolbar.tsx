import { useSyncExternalStore } from 'react'
import {
  FAULT_SCENARIOS,
  activeFaultScenario,
  setFaultScenario,
  subscribeFaultScenario,
  type FaultScenarioId,
} from '@/services/faults/faults'

/** Dev-only toolbar for the fault-injection layer (issue #407). Never rendered in production. */
export const FaultToolbar = () => {
  const active = useSyncExternalStore(subscribeFaultScenario, activeFaultScenario, activeFaultScenario)

  return (
    <div className="fault-toolbar" role="region" aria-label="Fault injection (dev only)">
      <label className="fault-toolbar__label" htmlFor="fault-scenario">
        Fault injection
      </label>
      <select
        id="fault-scenario"
        className="fault-toolbar__select"
        value={active}
        onChange={(event) => setFaultScenario(event.target.value as FaultScenarioId)}
      >
        {FAULT_SCENARIOS.map((scenario) => (
          <option key={scenario.id} value={scenario.id}>
            {scenario.label}
          </option>
        ))}
      </select>
      <span className="fault-toolbar__hint">
        {FAULT_SCENARIOS.find((scenario) => scenario.id === active)?.description}
      </span>
    </div>
  )
}

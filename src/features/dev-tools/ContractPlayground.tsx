import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { rpc, type xdr } from '@stellar/stellar-sdk'
import { Button, ErrorMessage, LoadingState, SectionHeader } from '@/components/ui'
import { PageContainer } from '@/layouts'
import { stellarService } from '@/services/stellar/stellarService'
import { describeContractError, extractContractErrorCode, getContractErrorCodeString } from '@/services/stellar/contractErrors'
import {
  type ContractSpec,
  formatNative,
  isViewFunction,
  loadFolderContractSpec,
  parseArgValue,
  specTypeName,
} from '@/services/stellar/contractSpec'

type ViewFunction = ReturnType<ContractSpec['funcs']>[number]

type PlaygroundResult =
  | { kind: 'success'; value: string; rawXdr: string; cpuInstructions: string; readBytes: number; latestLedger: number }
  | { kind: 'contract-error'; code: number | null; message: string; raw: string }
  | { kind: 'failure'; message: string }

const describeSimulationError = (error: string): Extract<PlaygroundResult, { kind: 'contract-error' }> => {
  const code = extractContractErrorCode(error)
  if (code === null) return { kind: 'contract-error', code: null, message: error.split('\n')[0] ?? error, raw: error }
  const catalogCode = getContractErrorCodeString(code)
  return {
    kind: 'contract-error',
    code,
    message: `${catalogCode ? `${catalogCode}: ` : ''}${describeContractError(code)}`,
    raw: error,
  }
}

const runView = async (spec: ContractSpec, fn: ViewFunction, inputs: Record<string, string>): Promise<PlaygroundResult> => {
  const name = fn.name().toString()
  let args: xdr.ScVal[]
  try {
    const nativeArgs = Object.fromEntries(
      fn.inputs().map((input) => [input.name().toString(), parseArgValue(specTypeName(input.type()), inputs[input.name().toString()] ?? '')]),
    )
    args = spec.funcArgsToScVals(name, nativeArgs)
  } catch (error) {
    return { kind: 'failure', message: error instanceof Error ? error.message : 'Invalid arguments.' }
  }

  const response = await stellarService.simulateContractView(name, args)
  if (rpc.Api.isSimulationError(response)) return describeSimulationError(response.error)

  const retval = response.result?.retval
  const data = response.transactionData.build()
  return {
    kind: 'success',
    value: formatNative(retval ? spec.funcResToNative(name, retval) : undefined),
    rawXdr: retval ? retval.toXDR('base64') : '',
    cpuInstructions: String(response.cost?.cpuInsns ?? '0'),
    readBytes: data.resources().diskReadBytes(),
    latestLedger: response.latestLedger,
  }
}

const ViewForm = ({ spec, fn }: { spec: ContractSpec; fn: ViewFunction }) => {
  const name = fn.name().toString()
  const inputs = fn.inputs()
  const [values, setValues] = useState<Record<string, string>>({})
  const [result, setResult] = useState<PlaygroundResult | null>(null)
  const [running, setRunning] = useState(false)

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRunning(true)
    try {
      setResult(await runView(spec, fn, values))
    } catch (error) {
      setResult({ kind: 'failure', message: error instanceof Error ? error.message : 'Simulation failed.' })
    } finally {
      setRunning(false)
    }
  }

  return (
    <section aria-labelledby={`fn-${name}`} className="playground-function">
      <h3 id={`fn-${name}`}>{name}</h3>
      <form onSubmit={onSubmit}>
        {inputs.map((input) => {
          const inputName = input.name().toString()
          const id = `${name}-${inputName}`
          return (
            <div key={inputName}>
              <label htmlFor={id}>
                {inputName} <code>{specTypeName(input.type())}</code>
              </label>
              <input
                id={id}
                value={values[inputName] ?? ''}
                onChange={(event) => setValues((current) => ({ ...current, [inputName]: event.target.value }))}
              />
            </div>
          )
        })}
        <Button type="submit" variant="secondary" disabled={running}>
          {running ? 'Simulating…' : 'Simulate'}
        </Button>
      </form>
      {result?.kind === 'success' ? (
        <dl aria-live="polite">
          <dt>Result</dt>
          <dd>
            <pre>{result.value}</pre>
          </dd>
          <dt>Raw XDR</dt>
          <dd>
            <code>{result.rawXdr || '(void)'}</code>
          </dd>
          <dt>CPU instructions</dt>
          <dd>{result.cpuInstructions}</dd>
          <dt>Read bytes</dt>
          <dd>{result.readBytes}</dd>
          <dt>Latest ledger</dt>
          <dd>{result.latestLedger}</dd>
        </dl>
      ) : null}
      {result?.kind === 'contract-error' ? (
        <>
          <ErrorMessage message={result.message} />
          <details>
            <summary>Raw simulation error</summary>
            <pre>{result.raw}</pre>
          </details>
        </>
      ) : null}
      {result?.kind === 'failure' ? <ErrorMessage message={result.message} /> : null}
    </section>
  )
}

export const ContractPlayground = () => {
  const [spec, setSpec] = useState<ContractSpec | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    loadFolderContractSpec()
      .then((loaded) => active && setSpec(loaded))
      .catch((error: unknown) => active && setLoadError(error instanceof Error ? error.message : 'Could not load the contract spec.'))
    return () => {
      active = false
    }
  }, [])

  const views = useMemo(() => (spec ? spec.funcs().filter((fn) => isViewFunction(fn.name().toString())) : []), [spec])

  return (
    <PageContainer>
      <SectionHeader
        eyebrow="Developer"
        title="Contract playground"
        description="Read-only Folder contract calls, simulated against the RPC. Nothing is submitted."
      />
      {!spec && !loadError ? <LoadingState label="Loading contract spec…" /> : null}
      {loadError ? <ErrorMessage message={loadError} /> : null}
      {spec ? views.map((fn) => <ViewForm key={fn.name().toString()} spec={spec} fn={fn} />) : null}
    </PageContainer>
  )
}

import type { CredentialVerificationResult } from './credential'
import type { CredentialWorkerRequest, CredentialWorkerResponse } from './credential.worker'

type Pending = {
  resolve: (result: CredentialVerificationResult) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let workerUnavailable = false
let nextId = 1
const pending = new Map<number, Pending>()

const failAll = (error: Error) => {
  for (const { reject } of pending.values()) reject(error)
  pending.clear()
}

const getWorker = (): Worker | null => {
  if (workerUnavailable || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('./credential.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    workerUnavailable = true
    return null
  }
  worker.onmessage = (event: MessageEvent<CredentialWorkerResponse>) => {
    const response = event.data
    const entry = pending.get(response.id)
    if (!entry) return
    pending.delete(response.id)
    if (response.ok) entry.resolve(response.result)
    else entry.reject(new Error(response.error))
  }
  worker.onerror = () => {
    workerUnavailable = true
    worker?.terminate()
    worker = null
    failAll(new Error('Credential worker failed'))
  }
  return worker
}

/** Verifies a credential in a web worker so parsing and checks stay off the main thread. */
export const verifyCredentialInWorker = (credential: string): Promise<CredentialVerificationResult> => {
  const active = getWorker()
  if (!active) return Promise.reject(new Error('Credential worker unavailable'))
  const id = nextId++
  return new Promise<CredentialVerificationResult>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    try {
      active.postMessage({ id, credential } satisfies CredentialWorkerRequest)
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

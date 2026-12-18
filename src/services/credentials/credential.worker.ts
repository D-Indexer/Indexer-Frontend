import { verifyCredential, type CredentialVerificationResult } from './credential'

export type CredentialWorkerRequest = { id: number; credential: string }

export type CredentialWorkerResponse =
  | { id: number; ok: true; result: CredentialVerificationResult }
  | { id: number; ok: false; error: string }

/** Worker entry point: verifies a credential off the main thread. */
export const handleCredentialWorkerRequest = async ({
  id,
  credential,
}: CredentialWorkerRequest): Promise<CredentialWorkerResponse> => {
  try {
    const result = await verifyCredential(credential, {
      resolveDid: async () => null,
      fetchStatusList: async () => null,
    })
    return { id, ok: true, result }
  } catch (error) {
    return { id, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<CredentialWorkerRequest>) => void) | null
  postMessage: (message: CredentialWorkerResponse) => void
}

if (typeof scope.postMessage === 'function' && typeof window === 'undefined') {
  scope.onmessage = (event) => {
    void handleCredentialWorkerRequest(event.data).then((response) => scope.postMessage(response))
  }
}

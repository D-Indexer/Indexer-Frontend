import { ImageSanitizeError, type SanitizedImage, type SanitizeImageOptions } from './imageSanitizer'
import type { ImageWorkerRequest, ImageWorkerResponse } from './image.worker'

type Pending = {
  resolve: (result: SanitizedImage) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, Pending>()

const failAll = (error: Error) => {
  for (const { reject } of pending.values()) reject(error)
  pending.clear()
}

const getWorker = (): Worker | null => {
  if (worker) return worker
  if (typeof Worker === 'undefined') return null
  worker = new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
    const response = event.data
    const entry = pending.get(response.id)
    if (!entry) return
    pending.delete(response.id)
    if (response.ok) entry.resolve(response.result)
    else entry.reject(new ImageSanitizeError(response.error, response.code))
  }
  worker.onerror = () => {
    worker?.terminate()
    worker = null
    failAll(new ImageSanitizeError('Image worker failed', 'worker_unavailable'))
  }
  return worker
}

/**
 * Strips metadata from an image in a dedicated worker, so decoding and encoding never block the
 * main thread. Rejects with an `ImageSanitizeError` when Workers are unavailable: there is no
 * main-thread fallback, because that would break the off-main-thread guarantee.
 */
export const sanitizeImageOffThread = (
  file: Blob,
  options?: Partial<SanitizeImageOptions>,
): Promise<SanitizedImage> => {
  const active = getWorker()
  if (!active) {
    return Promise.reject(new ImageSanitizeError('Image processing needs Web Worker support.', 'worker_unavailable'))
  }
  const id = nextId++
  return new Promise<SanitizedImage>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    try {
      active.postMessage({ id, file, options } satisfies ImageWorkerRequest)
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

import { describeRemovedMetadata } from './imageMetadata'
import type { ImageWorkerRequest, ImageWorkerResponse } from './image.worker'

export type ImageSanitizeErrorCode = 'unsupported_type' | 'too_large' | 'unsupported_browser' | 'processing_failed'

export class ImageSanitizeError extends Error {
  code: ImageSanitizeErrorCode
  constructor(message: string, code: ImageSanitizeErrorCode) {
    super(message)
    this.name = 'ImageSanitizeError'
    this.code = code
  }
}

export const IMAGE_LIMITS = {
  acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
  maxInputBytes: 20 * 1024 * 1024,
  maxOutputBytes: 5 * 1024 * 1024,
  maxDimension: 4096,
  quality: 0.85,
} as const

export type SanitizedImage = {
  blob: Blob
  width: number
  height: number
  /** User-facing notices, e.g. "Location data removed". Empty when the source had no metadata. */
  removed: string[]
}

type Pending = {
  resolve: (response: ImageWorkerResponse) => void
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
  try {
    worker = new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    return null
  }
  worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
    const response = event.data
    const entry = pending.get(response.id)
    if (!entry) return
    pending.delete(response.id)
    entry.resolve(response)
  }
  worker.onerror = () => {
    worker?.terminate()
    worker = null
    failAll(new ImageSanitizeError('The image worker failed.', 'processing_failed'))
  }
  return worker
}

/**
 * Strips EXIF (including GPS), XMP and colour-profile metadata by re-encoding the image as WebP in a
 * worker, applying its EXIF orientation first so it looks the same after re-encoding.
 */
export const sanitizeImage = async (file: Blob): Promise<SanitizedImage> => {
  if (!IMAGE_LIMITS.acceptedTypes.includes(file.type)) {
    throw new ImageSanitizeError('Choose a JPEG, PNG or WebP image.', 'unsupported_type')
  }
  if (file.size > IMAGE_LIMITS.maxInputBytes) {
    throw new ImageSanitizeError('Images must be 20 MB or smaller.', 'too_large')
  }
  const active = getWorker()
  if (!active) {
    throw new ImageSanitizeError('This browser cannot process images in a background worker.', 'unsupported_browser')
  }

  const bytes = await file.arrayBuffer()
  const id = nextId++
  const response = await new Promise<ImageWorkerResponse>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    try {
      active.postMessage(
        {
          id,
          bytes,
          mimeType: file.type,
          maxDimension: IMAGE_LIMITS.maxDimension,
          quality: IMAGE_LIMITS.quality,
        } satisfies ImageWorkerRequest,
        [bytes],
      )
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })

  if (!response.ok) {
    throw new ImageSanitizeError(`Could not process this image: ${response.error}`, 'processing_failed')
  }
  if (response.blob.size > IMAGE_LIMITS.maxOutputBytes) {
    throw new ImageSanitizeError('This image is too large even after resizing. Try a smaller photo.', 'too_large')
  }
  return {
    blob: response.blob,
    width: response.width,
    height: response.height,
    removed: describeRemovedMetadata(response.removed),
  }
}

import { ImageSanitizeError, sanitizeImage, type SanitizedImage, type SanitizeImageOptions, type ImageSanitizeErrorCode } from './imageSanitizer'

export type ImageWorkerRequest = { id: number; file: Blob; options?: Partial<SanitizeImageOptions> }

export type ImageWorkerResponse =
  | { id: number; ok: true; result: SanitizedImage }
  | { id: number; ok: false; code: ImageSanitizeErrorCode; error: string }

/** Worker entry point: sanitizes the transferred file and posts the result back. */
export const handleImageWorkerRequest = async ({ id, file, options }: ImageWorkerRequest): Promise<ImageWorkerResponse> => {
  try {
    return { id, ok: true, result: await sanitizeImage(file, options) }
  } catch (error) {
    if (error instanceof ImageSanitizeError) return { id, ok: false, code: error.code, error: error.message }
    return { id, ok: false, code: 'processing_failed', error: 'The image could not be processed.' }
  }
}

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null
  postMessage: (message: ImageWorkerResponse) => void
}

if (typeof scope.postMessage === 'function' && typeof window === 'undefined') {
  scope.onmessage = (event) => {
    void handleImageWorkerRequest(event.data).then((response) => scope.postMessage(response))
  }
}

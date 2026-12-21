import { type ImageMetadataReport, inspectImageMetadata } from './imageMetadata'

export type ImageWorkerRequest = {
  id: number
  bytes: ArrayBuffer
  mimeType: string
  maxDimension: number
  quality: number
}

export type ImageWorkerResponse =
  | { id: number; ok: true; blob: Blob; width: number; height: number; removed: ImageMetadataReport }
  | { id: number; ok: false; error: string }

/** Scales the box down to fit `maxDimension` on its longest side, keeping the aspect ratio. Never upscales. */
export const planResize = (width: number, height: number, maxDimension: number) => {
  const scale = Math.min(1, maxDimension / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/**
 * Re-encodes the image as WebP. Decoding applies the EXIF orientation to the pixels, and drawing
 * them onto a fresh canvas emits no metadata, so the output carries no EXIF/XMP/ICC segments.
 */
export const processImage = async (request: ImageWorkerRequest): Promise<ImageWorkerResponse> => {
  const { id, bytes, mimeType, maxDimension, quality } = request
  try {
    const removed = inspectImageMetadata(new Uint8Array(bytes))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: mimeType }), {
      imageOrientation: 'from-image',
    })
    try {
      const size = planResize(bitmap.width, bitmap.height, maxDimension)
      const canvas = new OffscreenCanvas(size.width, size.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas 2D is unavailable in this browser.')
      context.drawImage(bitmap, 0, 0, size.width, size.height)
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
      return { id, ok: true, blob, width: size.width, height: size.height, removed }
    } finally {
      bitmap.close()
    }
  } catch (error) {
    return { id, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null
  postMessage: (message: ImageWorkerResponse) => void
}

if (typeof scope.postMessage === 'function' && typeof window === 'undefined') {
  scope.onmessage = (event) => {
    void processImage(event.data).then((response) => scope.postMessage(response))
  }
}

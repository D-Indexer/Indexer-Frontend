import { afterEach, describe, expect, it, vi } from 'vitest'
import { exifPayload, jpeg, jpegSegment, toArrayBuffer } from '@/testing/imageFixtures'
import { type ImageWorkerRequest, planResize, processImage } from './image.worker'

const gpsJpeg = jpeg(jpegSegment(0xe1, exifPayload({ gps: true })))

const request = (overrides: Partial<ImageWorkerRequest> = {}): ImageWorkerRequest => ({
  id: 7,
  bytes: toArrayBuffer(gpsJpeg),
  mimeType: 'image/jpeg',
  maxDimension: 4096,
  quality: 0.85,
  ...overrides,
})

const stubBrowserImageApis = (width: number, height: number) => {
  const close = vi.fn()
  const decode = vi.fn(async () => ({ width, height, close }))
  const drawImage = vi.fn()
  const convertToBlob = vi.fn(async () => new Blob(['webp-bytes'], { type: 'image/webp' }))
  const canvases: { width: number; height: number }[] = []

  class FakeOffscreenCanvas {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
      canvases.push(this)
    }
    getContext() {
      return { drawImage }
    }
    convertToBlob = convertToBlob
  }

  vi.stubGlobal('createImageBitmap', decode)
  vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)
  return { close, decode, drawImage, convertToBlob, canvases }
}

describe('planResize', () => {
  it('keeps images that already fit', () => {
    expect(planResize(800, 600, 4096)).toEqual({ width: 800, height: 600 })
  })

  it('scales the longest side down to the limit and keeps the aspect ratio', () => {
    expect(planResize(8000, 4000, 4096)).toEqual({ width: 4096, height: 2048 })
  })
})

describe('processImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('decodes with EXIF orientation applied and re-encodes as WebP at the requested quality', async () => {
    const { decode, drawImage, convertToBlob, close } = stubBrowserImageApis(800, 600)

    const response = await processImage(request())

    expect(decode).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: 'from-image' })
    expect(drawImage).toHaveBeenCalledWith(expect.objectContaining({ width: 800 }), 0, 0, 800, 600)
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/webp', quality: 0.85 })
    expect(close).toHaveBeenCalled()
    expect(response).toMatchObject({ id: 7, ok: true, width: 800, height: 600 })
  })

  it('reports the location metadata found in the source file', async () => {
    stubBrowserImageApis(800, 600)

    const response = await processImage(request())

    expect(response).toMatchObject({ ok: true, removed: { gps: true, exif: true, xmp: false, icc: false } })
  })

  it('downscales oversized images before encoding', async () => {
    const { canvases, drawImage } = stubBrowserImageApis(8000, 4000)

    await processImage(request({ maxDimension: 4096 }))

    expect(canvases[0]).toMatchObject({ width: 4096, height: 2048 })
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 4096, 2048)
  })

  it('returns an error response when the image cannot be decoded', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('corrupt JPEG'))))

    const response = await processImage(request())

    expect(response).toEqual({ id: 7, ok: false, error: 'corrupt JPEG' })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { ImageSanitizeError, sanitizeImage, scanMetadata, type ImageCodec } from './imageSanitizer'
import { handleImageWorkerRequest } from './image.worker'

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const ascii = (text: string) => new Uint8Array([...text].map((char) => char.charCodeAt(0)))

/** A little-endian TIFF block whose IFD0 holds a single GPSInfo pointer entry. */
const tiffWithGps = () => {
  const bytes = new Uint8Array(26)
  const view = new DataView(bytes.buffer)
  bytes.set([0x49, 0x49, 0x2a, 0x00])
  view.setUint32(4, 8, true)
  view.setUint16(8, 1, true)
  view.setUint16(10, 0x8825, true)
  view.setUint16(12, 4, true)
  view.setUint32(14, 1, true)
  view.setUint32(18, 0, true)
  view.setUint32(22, 0, true)
  return bytes
}

const u16be = (value: number) => new Uint8Array([(value >> 8) & 0xff, value & 0xff])

const jpegWithGps = () => {
  const payload = concat(ascii('Exif\u0000\u0000'), tiffWithGps())
  const app1 = concat(new Uint8Array([0xff, 0xe1]), u16be(payload.length + 2), payload)
  return concat(new Uint8Array([0xff, 0xd8]), app1, new Uint8Array([0xff, 0xd9]))
}

const jpegWithXmp = () => {
  const payload = concat(ascii('http://ns.adobe.com/xap/1.0/\u0000'), ascii('<x:xmpmeta/>'))
  const app1 = concat(new Uint8Array([0xff, 0xe1]), u16be(payload.length + 2), payload)
  return concat(new Uint8Array([0xff, 0xd8]), app1, new Uint8Array([0xff, 0xd9]))
}

const u32be = (value: number) => new Uint8Array([(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff])
const u32le = (value: number) => new Uint8Array([value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff])

const pngChunk = (type: string, data: Uint8Array) => concat(u32be(data.length), ascii(type), data, new Uint8Array(4))

const pngWithGps = () =>
  concat(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', new Uint8Array(13)),
    pngChunk('eXIf', tiffWithGps()),
    pngChunk('IEND', new Uint8Array()),
  )

const webpChunk = (type: string, data: Uint8Array) =>
  concat(ascii(type), u32le(data.length), data, data.length % 2 ? new Uint8Array(1) : new Uint8Array())

const webpWith = (...chunks: Uint8Array[]) => {
  const body = concat(ascii('WEBP'), ...chunks)
  return concat(ascii('RIFF'), u32le(body.length), body)
}

const webpWithGps = () => webpWith(webpChunk('EXIF', concat(ascii('Exif\u0000\u0000'), tiffWithGps())))

const cleanWebp = () => webpWith(webpChunk('VP8 ', new Uint8Array(10)))

const blobOf = (bytes: Uint8Array, type: string) => new Blob([bytes as BlobPart], { type })

const fakeBitmap = (width: number, height: number) => ({ width, height, close: vi.fn() }) as unknown as ImageBitmap

const codecWith = (overrides: Partial<ImageCodec> = {}, width = 800, height = 600): ImageCodec => ({
  decode: vi.fn(async () => fakeBitmap(width, height)),
  encode: vi.fn(async () => blobOf(cleanWebp(), 'image/webp')),
  ...overrides,
})

const containsAscii = (bytes: Uint8Array, text: string) => {
  const needle = ascii(text)
  return bytes.some((_, index) => needle.every((byte, offset) => bytes[index + offset] === byte))
}

describe('scanMetadata', () => {
  it('detects EXIF and GPS in JPEG, PNG and WebP fixtures', () => {
    for (const bytes of [jpegWithGps(), pngWithGps(), webpWithGps()]) {
      expect(scanMetadata(bytes)).toEqual({ exif: true, xmp: false, gps: true })
    }
  })

  it('detects XMP packets without GPS', () => {
    expect(scanMetadata(jpegWithXmp())).toEqual({ exif: false, xmp: true, gps: false })
  })

  it('reports clean images as carrying no metadata', () => {
    expect(scanMetadata(cleanWebp())).toEqual({ exif: false, xmp: false, gps: false })
  })

  it('returns null for unrecognised bytes', () => {
    expect(scanMetadata(ascii('GIF89a'))).toBeNull()
  })
})

describe('sanitizeImage', () => {
  it('re-encodes a GPS-tagged JPEG so the output carries no EXIF or XMP', async () => {
    const codec = codecWith()
    const result = await sanitizeImage(blobOf(jpegWithGps(), 'image/jpeg'), {}, codec)

    expect(result.before).toEqual({ exif: true, xmp: false, gps: true })
    expect(result.after).toEqual({ exif: false, xmp: false, gps: false })
    expect(result.blob.type).toBe('image/webp')
    const output = new Uint8Array(await result.blob.arrayBuffer())
    expect(containsAscii(output, 'Exif')).toBe(false)
    expect(containsAscii(output, 'xap/1.0')).toBe(false)
    expect(codec.encode).toHaveBeenCalledWith(expect.anything(), { width: 800, height: 600 }, 0.85)
  })

  it('removes XMP from PNG input', async () => {
    const result = await sanitizeImage(blobOf(pngWithGps(), 'image/png'), {}, codecWith())
    expect(result.after).toEqual({ exif: false, xmp: false, gps: false })
  })

  it('rejects an encoder that hands back metadata-bearing bytes', async () => {
    const codec = codecWith({ encode: async () => blobOf(webpWithGps(), 'image/webp') })
    await expect(sanitizeImage(blobOf(jpegWithGps(), 'image/jpeg'), {}, codec)).rejects.toMatchObject({
      code: 'encode_failed',
    })
  })

  it('closes the decoded bitmap even when encoding fails', async () => {
    const bitmap = fakeBitmap(10, 10)
    const codec = codecWith({
      decode: async () => bitmap,
      encode: async () => {
        throw new Error('boom')
      },
    })
    await expect(sanitizeImage(blobOf(cleanWebp(), 'image/webp'), {}, codec)).rejects.toMatchObject({
      code: 'encode_failed',
    })
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('downscales oversized images to the maximum edge, preserving aspect ratio', async () => {
    const codec = codecWith({}, 4000, 3000)
    const result = await sanitizeImage(blobOf(cleanWebp(), 'image/webp'), {}, codec)

    expect(codec.encode).toHaveBeenCalledWith(expect.anything(), { width: 2048, height: 1536 }, 0.85)
    expect(result).toMatchObject({ width: 2048, height: 1536, resized: true })
  })

  it('leaves images within the limit at their original size', async () => {
    const result = await sanitizeImage(blobOf(cleanWebp(), 'image/webp'), {}, codecWith({}, 800, 600))
    expect(result).toMatchObject({ width: 800, height: 600, resized: false })
  })

  it('rejects unsupported MIME types before reading the file', async () => {
    const codec = codecWith()
    await expect(sanitizeImage(blobOf(ascii('GIF89a'), 'image/gif'), {}, codec)).rejects.toMatchObject({
      code: 'unsupported_type',
    })
    expect(codec.decode).not.toHaveBeenCalled()
  })

  it('rejects bytes whose signature does not match an allowed type', async () => {
    await expect(sanitizeImage(blobOf(ascii('not an image'), 'image/png'), {}, codecWith())).rejects.toMatchObject({
      code: 'unsupported_type',
    })
  })

  it('rejects files over the byte limit', async () => {
    await expect(
      sanitizeImage(blobOf(jpegWithGps(), 'image/jpeg'), { maxInputBytes: 10 }, codecWith()),
    ).rejects.toMatchObject({ code: 'too_large', message: 'Images must be 0 MB or smaller.' })
  })

  it('reports decode failures', async () => {
    const codec = codecWith({
      decode: async () => {
        throw new Error('corrupt')
      },
    })
    const error = await sanitizeImage(blobOf(jpegWithGps(), 'image/jpeg'), {}, codec).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ImageSanitizeError)
    expect(error).toMatchObject({ code: 'decode_failed' })
  })
})

describe('handleImageWorkerRequest', () => {
  it('returns a typed error response for rejected input', async () => {
    const response = await handleImageWorkerRequest({
      id: 7,
      file: blobOf(ascii('GIF89a'), 'image/gif'),
    })
    expect(response).toEqual({
      id: 7,
      ok: false,
      code: 'unsupported_type',
      error: 'Choose a JPEG, PNG or WebP image.',
    })
  })
})

/**
 * Strips EXIF, XMP and GPS metadata from user images before their bytes leave the browser.
 *
 * Pinned IPFS content is effectively permanent, so the image is decoded (applying EXIF
 * orientation) and re-encoded to WebP through a canvas. A canvas re-encode carries no metadata
 * segments by construction. The input is scanned before and the output after, and the output
 * is rejected if any EXIF/XMP/GPS survives.
 */

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type ImageSanitizeErrorCode =
  | 'unsupported_type'
  | 'too_large'
  | 'decode_failed'
  | 'encode_failed'
  | 'processing_failed'
  | 'worker_unavailable'

export class ImageSanitizeError extends Error {
  code: ImageSanitizeErrorCode
  constructor(message: string, code: ImageSanitizeErrorCode) {
    super(message)
    this.name = 'ImageSanitizeError'
    this.code = code
  }
}

export interface SanitizeImageOptions {
  /** Largest accepted input file, in bytes. */
  maxInputBytes: number
  /** Longest accepted output edge, in pixels. Larger images are downscaled, never cropped. */
  maxDimension: number
  /** WebP encoder quality, 0–1. */
  quality: number
}

export const DEFAULT_SANITIZE_OPTIONS: SanitizeImageOptions = {
  maxInputBytes: 10 * 1024 * 1024,
  maxDimension: 2048,
  quality: 0.85,
}

export interface MetadataReport {
  exif: boolean
  xmp: boolean
  gps: boolean
}

export interface SanitizedImage {
  blob: Blob
  width: number
  height: number
  resized: boolean
  /** Metadata found in the original file. */
  before: MetadataReport
  /** Metadata found in the re-encoded output. Always empty on success. */
  after: MetadataReport
}

export interface ImageCodec {
  decode(blob: Blob): Promise<ImageBitmap>
  encode(bitmap: ImageBitmap, size: { width: number; height: number }, quality: number): Promise<Blob>
}

const GPS_INFO_TAG = 0x8825
const EXIF_HEADER = 'Exif\u0000\u0000'
const XMP_APP1_HEADER = 'http://ns.adobe.com/xap/1.0/\u0000'
const XMP_EXTENDED_APP1_HEADER = 'http://ns.adobe.com/xmp/extension/\u0000'
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const PNG_XMP_KEYWORD = 'XML:com.adobe.xmp'

const emptyReport = (): MetadataReport => ({ exif: false, xmp: false, gps: false })

const matchesAt = (bytes: Uint8Array, offset: number, text: string): boolean =>
  [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0))

const asciiAt = (bytes: Uint8Array, offset: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(offset, offset + length))

const viewOf = (bytes: Uint8Array, start: number, end: number): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset + start, end - start)

/** Returns true when the TIFF block's IFD0 points at a GPS info directory. Throws on malformed data. */
const tiffHasGps = (tiff: DataView): boolean => {
  const little = tiff.getUint16(0) === 0x4949
  if (!little && tiff.getUint16(0) !== 0x4d4d) return false
  const ifd0 = tiff.getUint32(4, little)
  const count = tiff.getUint16(ifd0, little)
  for (let index = 0; index < count; index += 1) {
    if (tiff.getUint16(ifd0 + 2 + index * 12, little) === GPS_INFO_TAG) return true
  }
  return false
}

const scanJpeg = (bytes: Uint8Array): MetadataReport => {
  const report = emptyReport()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]
    // SOS and EOI end the metadata section; entropy-coded data follows SOS.
    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2
      continue
    }
    const length = view.getUint16(offset + 2)
    const end = offset + 2 + length
    if (length < 2 || end > bytes.length) break
    if (marker === 0xe1) {
      const start = offset + 4
      if (matchesAt(bytes, start, EXIF_HEADER)) {
        report.exif = true
        if (tiffHasGps(viewOf(bytes, start + EXIF_HEADER.length, end))) report.gps = true
      } else if (matchesAt(bytes, start, XMP_APP1_HEADER) || matchesAt(bytes, start, XMP_EXTENDED_APP1_HEADER)) {
        report.xmp = true
      }
    }
    offset = end
  }
  return report
}

const scanPng = (bytes: Uint8Array): MetadataReport => {
  const report = emptyReport()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = PNG_SIGNATURE.length
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset)
    const type = asciiAt(bytes, offset + 4, 4)
    const start = offset + 8
    const end = start + length
    if (end > bytes.length) break
    if (type === 'eXIf') {
      report.exif = true
      if (tiffHasGps(viewOf(bytes, start, end))) report.gps = true
    } else if (type === 'iTXt' && matchesAt(bytes, start, PNG_XMP_KEYWORD)) {
      report.xmp = true
    }
    if (type === 'IEND') break
    offset = end + 4 // Skip the CRC.
  }
  return report
}

const scanWebp = (bytes: Uint8Array): MetadataReport => {
  const report = emptyReport()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const type = asciiAt(bytes, offset, 4)
    const size = view.getUint32(offset + 4, true)
    const start = offset + 8
    const end = start + size
    if (end > bytes.length) break
    if (type === 'EXIF') {
      report.exif = true
      const tiffStart = matchesAt(bytes, start, EXIF_HEADER) ? start + EXIF_HEADER.length : start
      if (tiffHasGps(viewOf(bytes, tiffStart, end))) report.gps = true
    } else if (type === 'XMP ') {
      report.xmp = true
    }
    offset = end + (size % 2)
  }
  return report
}

const isWebp = (bytes: Uint8Array): boolean => matchesAt(bytes, 0, 'RIFF') && matchesAt(bytes, 8, 'WEBP')

/**
 * Reports which metadata kinds a JPEG, PNG or WebP file carries, detected by magic bytes.
 * Returns `null` for anything else. Malformed metadata is reported as absent rather than throwing.
 */
export const scanMetadata = (bytes: Uint8Array): MetadataReport | null => {
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return scanJpeg(bytes)
    if (PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return scanPng(bytes)
    if (isWebp(bytes)) return scanWebp(bytes)
    return null
  } catch {
    return emptyReport()
  }
}

const browserCodec: ImageCodec = {
  decode: (blob) => createImageBitmap(blob, { imageOrientation: 'from-image' }),
  encode: async (bitmap, { width, height }, quality) => {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('2D canvas is unavailable')
    context.drawImage(bitmap, 0, 0, width, height)
    return canvas.convertToBlob({ type: 'image/webp', quality })
  },
}

/**
 * Re-encodes an image without its metadata. Use `sanitizeImageOffThread` from a page; this
 * function runs wherever it is called, so the codec argument exists for tests.
 */
export const sanitizeImage = async (
  file: Blob,
  options: Partial<SanitizeImageOptions> = {},
  codec: ImageCodec = browserCodec,
): Promise<SanitizedImage> => {
  const settings = { ...DEFAULT_SANITIZE_OPTIONS, ...options }
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ImageSanitizeError('Choose a JPEG, PNG or WebP image.', 'unsupported_type')
  }
  if (file.size > settings.maxInputBytes) {
    const megabytes = Math.round(settings.maxInputBytes / (1024 * 1024))
    throw new ImageSanitizeError(`Images must be ${megabytes} MB or smaller.`, 'too_large')
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const before = scanMetadata(bytes)
  if (!before) throw new ImageSanitizeError('The file is not a valid JPEG, PNG or WebP image.', 'unsupported_type')

  let bitmap: ImageBitmap
  try {
    bitmap = await codec.decode(file)
  } catch {
    throw new ImageSanitizeError('The image could not be decoded.', 'decode_failed')
  }

  try {
    const scale = Math.min(1, settings.maxDimension / Math.max(bitmap.width, bitmap.height))
    const size = {
      width: Math.max(1, Math.round(bitmap.width * scale)),
      height: Math.max(1, Math.round(bitmap.height * scale)),
    }

    let blob: Blob
    try {
      blob = await codec.encode(bitmap, size, settings.quality)
    } catch {
      throw new ImageSanitizeError('The image could not be re-encoded.', 'encode_failed')
    }

    const after = scanMetadata(new Uint8Array(await blob.arrayBuffer())) ?? emptyReport()
    if (after.exif || after.xmp || after.gps) {
      throw new ImageSanitizeError('Metadata could not be removed from the image.', 'encode_failed')
    }

    return { blob, ...size, resized: scale < 1, before, after }
  } finally {
    bitmap.close()
  }
}

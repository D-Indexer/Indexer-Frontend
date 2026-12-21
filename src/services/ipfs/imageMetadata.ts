/**
 * Detects privacy-relevant metadata segments in JPEG, PNG and WebP files by walking their container
 * structure. The scan only describes what the file carries so the UI can say what was removed; the
 * removal itself happens by re-encoding the pixels (see `image.worker.ts`).
 */

export type ImageMetadataReport = {
  /** EXIF carries a GPS IFD pointer, i.e. the photo records where it was taken. */
  gps: boolean
  /** Any EXIF block (device model, serial numbers, capture times, ...). */
  exif: boolean
  xmp: boolean
  icc: boolean
}

const GPS_INFO_POINTER_TAG = 0x8825
const EXIF_PREFIX = 'Exif\0\0'
const XMP_JPEG_PREFIX = 'http://ns.adobe.com/xap/1.0/\0'
const XMP_PNG_KEYWORD = 'XML:com.adobe.xmp'
const ICC_JPEG_PREFIX = 'ICC_PROFILE\0'
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const emptyMetadataReport = (): ImageMetadataReport => ({ gps: false, exif: false, xmp: false, icc: false })

const readAscii = (view: DataView, offset: number, length: number): string =>
  String.fromCharCode(...Array.from({ length }, (_, index) => view.getUint8(offset + index)))

const asciiAt = (view: DataView, offset: number, text: string, end: number): boolean =>
  offset + text.length <= end && readAscii(view, offset, text.length) === text

/** Walks the IFD0 entries of a TIFF block looking for the GPSInfo pointer tag. */
const tiffHasGpsPointer = (view: DataView, start: number, end: number): boolean => {
  if (start + 8 > end) return false
  const order = view.getUint16(start)
  if (order !== 0x4949 && order !== 0x4d4d) return false
  const littleEndian = order === 0x4949
  if (view.getUint16(start + 2, littleEndian) !== 42) return false
  const ifd = start + view.getUint32(start + 4, littleEndian)
  if (ifd + 2 > end) return false
  const count = view.getUint16(ifd, littleEndian)
  for (let index = 0; index < count; index++) {
    const entry = ifd + 2 + index * 12
    if (entry + 12 > end) return false
    if (view.getUint16(entry, littleEndian) === GPS_INFO_POINTER_TAG) return true
  }
  return false
}

const recordExif = (view: DataView, start: number, end: number, report: ImageMetadataReport) => {
  report.exif = true
  const tiffStart = asciiAt(view, start, EXIF_PREFIX, end) ? start + EXIF_PREFIX.length : start
  if (tiffHasGpsPointer(view, tiffStart, end)) report.gps = true
}

const scanJpeg = (view: DataView, report: ImageMetadataReport) => {
  let offset = 2
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return
    const marker = view.getUint8(offset + 1)
    if (marker === 0xff) {
      offset += 1
      continue
    }
    // EOI or start-of-scan: entropy-coded image data follows, so no more header segments.
    if (marker === 0xd9 || marker === 0xda) return
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2
      continue
    }
    const length = view.getUint16(offset + 2)
    const start = offset + 4
    const end = offset + 2 + length
    if (length < 2 || end > view.byteLength) return
    if (marker === 0xe1) {
      if (asciiAt(view, start, EXIF_PREFIX, end)) recordExif(view, start, end, report)
      else if (asciiAt(view, start, XMP_JPEG_PREFIX, end)) report.xmp = true
    } else if (marker === 0xe2 && asciiAt(view, start, ICC_JPEG_PREFIX, end)) {
      report.icc = true
    }
    offset = end
  }
}

const scanPng = (view: DataView, report: ImageMetadataReport) => {
  let offset = PNG_SIGNATURE.length
  while (offset + 12 <= view.byteLength) {
    const length = view.getUint32(offset)
    const type = readAscii(view, offset + 4, 4)
    const start = offset + 8
    const end = start + length
    if (end + 4 > view.byteLength) return
    if (type === 'eXIf') recordExif(view, start, end, report)
    else if (type === 'iCCP') report.icc = true
    else if ((type === 'iTXt' || type === 'tEXt' || type === 'zTXt') && asciiAt(view, start, XMP_PNG_KEYWORD, end)) {
      report.xmp = true
    }
    if (type === 'IEND') return
    offset = end + 4
  }
}

const scanWebp = (view: DataView, report: ImageMetadataReport) => {
  let offset = 12
  while (offset + 8 <= view.byteLength) {
    const type = readAscii(view, offset, 4)
    const length = view.getUint32(offset + 4, true)
    const start = offset + 8
    const end = start + length
    if (end > view.byteLength) return
    if (type === 'EXIF') recordExif(view, start, end, report)
    else if (type === 'XMP ') report.xmp = true
    else if (type === 'ICCP') report.icc = true
    // RIFF chunks are padded to an even length.
    offset = end + (length % 2)
  }
}

/** Reports which privacy-relevant metadata a JPEG, PNG or WebP file carries. Unknown formats report nothing. */
export const inspectImageMetadata = (bytes: Uint8Array): ImageMetadataReport => {
  const report = emptyMetadataReport()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      scanJpeg(view, report)
    } else if (bytes[0] === PNG_SIGNATURE[0] && readAscii(view, 1, 3) === 'PNG') {
      scanPng(view, report)
    } else if (readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WEBP') {
      scanWebp(view, report)
    }
  } catch {
    // Truncated or malformed container: keep whatever was found before the damage.
  }
  return report
}

/** User-facing summary of what re-encoding removes, e.g. for a "Location data removed" notice. */
export const describeRemovedMetadata = (report: ImageMetadataReport): string[] => {
  const labels: string[] = []
  if (report.gps) labels.push('Location data removed')
  if (report.exif) labels.push('Camera and capture details removed')
  if (report.xmp) labels.push('Embedded XMP metadata removed')
  if (report.icc) labels.push('Colour profile removed')
  return labels
}

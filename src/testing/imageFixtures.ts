/**
 * Byte-level image fixtures carrying metadata, for tests of the image sanitiser. Built by hand so
 * the tests do not depend on binary files checked into the repo.
 */

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0))
const u16le = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff]
const u32le = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff]
const u16be = (value: number): number[] => [(value >> 8) & 0xff, value & 0xff]
const u32be = (value: number): number[] => [(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]

/** Little-endian TIFF block. With `gps`, IFD0 holds a GPSInfo pointer to an empty GPS IFD. */
export const exifTiff = ({ gps }: { gps: boolean }): number[] => {
  const header = [...ascii('II'), 0x2a, 0x00, ...u32le(8)]
  if (!gps) return [...header, ...u16le(0), ...u32le(0)]
  // IFD0 sits at offset 8: entry count, one 12-byte entry, next-IFD pointer (ends at 26).
  const entry = [...u16le(0x8825), ...u16le(4), ...u32le(1), ...u32le(26)]
  const ifd0 = [...u16le(1), ...entry, ...u32le(0)]
  // GPS IFD at offset 26: no entries.
  const gpsIfd = [...u16le(0), ...u32le(0)]
  return [...header, ...ifd0, ...gpsIfd]
}

export const exifPayload = (options: { gps: boolean }): number[] => [...ascii('Exif\0\0'), ...exifTiff(options)]

export const jpegSegment = (marker: number, payload: number[]): number[] => [
  0xff,
  marker,
  ...u16be(payload.length + 2),
  ...payload,
]

/** A JPEG with the given header segments (no real scan data). */
export const jpeg = (...segments: number[][]): Uint8Array =>
  Uint8Array.from([0xff, 0xd8, ...segments.flat(), 0xff, 0xd9])

export const pngChunk = (type: string, data: number[]): number[] => [
  ...u32be(data.length),
  ...ascii(type),
  ...data,
  ...u32be(0),
]

export const png = (...chunks: number[][]): Uint8Array =>
  Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat(), ...pngChunk('IEND', [])])

export const webpChunk = (fourCc: string, data: number[]): number[] => [
  ...ascii(fourCc),
  ...u32le(data.length),
  ...data,
  ...(data.length % 2 === 1 ? [0] : []),
]

export const webp = (...chunks: number[][]): Uint8Array => {
  const body = [...ascii('WEBP'), ...chunks.flat()]
  return Uint8Array.from([...ascii('RIFF'), ...u32le(body.length), ...body])
}

export const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

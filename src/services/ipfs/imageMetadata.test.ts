import { describe, expect, it } from 'vitest'
import { exifPayload, jpeg, jpegSegment, png, pngChunk, webp, webpChunk } from '@/testing/imageFixtures'
import { describeRemovedMetadata, emptyMetadataReport, inspectImageMetadata } from './imageMetadata'

const clean = emptyMetadataReport()
const xmpPayload = Array.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>', (char) => char.charCodeAt(0))
const iccPayload = Array.from('ICC_PROFILE\0\x01\x01', (char) => char.charCodeAt(0))

describe('inspectImageMetadata', () => {
  it('finds GPS location data in a JPEG EXIF block', () => {
    const bytes = jpeg(jpegSegment(0xe1, exifPayload({ gps: true })))

    expect(inspectImageMetadata(bytes)).toEqual({ gps: true, exif: true, xmp: false, icc: false })
  })

  it('reports EXIF without GPS as non-location metadata', () => {
    const bytes = jpeg(jpegSegment(0xe1, exifPayload({ gps: false })))

    expect(inspectImageMetadata(bytes)).toEqual({ gps: false, exif: true, xmp: false, icc: false })
  })

  it('finds XMP and ICC segments in a JPEG', () => {
    const bytes = jpeg(jpegSegment(0xe1, xmpPayload), jpegSegment(0xe2, iccPayload))

    expect(inspectImageMetadata(bytes)).toEqual({ gps: false, exif: false, xmp: true, icc: true })
  })

  it('reports nothing for a JPEG without header metadata', () => {
    expect(inspectImageMetadata(jpeg())).toEqual(clean)
  })

  it('finds GPS EXIF and XMP stored in PNG chunks', () => {
    const exifTiff = exifPayload({ gps: true }).slice(6)
    const bytes = png(pngChunk('eXIf', exifTiff), pngChunk('iTXt', Array.from('XML:com.adobe.xmp\0', (c) => c.charCodeAt(0))))

    expect(inspectImageMetadata(bytes)).toEqual({ gps: true, exif: true, xmp: true, icc: false })
  })

  it('finds GPS EXIF stored in a WebP EXIF chunk', () => {
    const bytes = webp(webpChunk('EXIF', exifPayload({ gps: true })), webpChunk('XMP ', [0x3c, 0x3e]))

    expect(inspectImageMetadata(bytes)).toEqual({ gps: true, exif: true, xmp: true, icc: false })
  })

  it('treats a truncated JPEG segment as the end of the scan instead of throwing', () => {
    const bytes = jpeg(jpegSegment(0xe1, exifPayload({ gps: true })))
    const truncated = bytes.slice(0, 20)

    expect(() => inspectImageMetadata(truncated)).not.toThrow()
  })

  it('reports nothing for an unknown format', () => {
    expect(inspectImageMetadata(Uint8Array.from([1, 2, 3, 4]))).toEqual(clean)
  })
})

describe('describeRemovedMetadata', () => {
  it('lists a user-facing notice for each kind of metadata found', () => {
    expect(describeRemovedMetadata({ gps: true, exif: true, xmp: true, icc: true })).toEqual([
      'Location data removed',
      'Camera and capture details removed',
      'Embedded XMP metadata removed',
      'Colour profile removed',
    ])
  })

  it('returns nothing when there was no metadata', () => {
    expect(describeRemovedMetadata(clean)).toEqual([])
  })
})

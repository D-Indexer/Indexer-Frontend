import { describe, expect, it } from 'vitest'
import { IMAGE_LIMITS, ImageSanitizeError, sanitizeImage } from './imageSanitizer'

describe('sanitizeImage', () => {
  it('rejects file types that are not JPEG, PNG or WebP', async () => {
    const gif = new File(['GIF89a'], 'photo.gif', { type: 'image/gif' })

    await expect(sanitizeImage(gif)).rejects.toMatchObject({ code: 'unsupported_type' })
  })

  it('rejects files over the input size limit before doing any work', async () => {
    const big = new File(['x'], 'photo.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: IMAGE_LIMITS.maxInputBytes + 1 })

    const error = await sanitizeImage(big).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ImageSanitizeError)
    expect(error).toMatchObject({ code: 'too_large', message: 'Images must be 20 MB or smaller.' })
  })

  it('reports an unsupported browser when Web Workers are unavailable', async () => {
    // jsdom has no Worker constructor, which is the same situation as an old browser.
    const jpg = new File(['\xff\xd8'], 'photo.jpg', { type: 'image/jpeg' })

    await expect(sanitizeImage(jpg)).rejects.toMatchObject({ code: 'unsupported_browser' })
  })
})

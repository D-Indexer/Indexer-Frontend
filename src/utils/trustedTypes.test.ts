import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodeQr, qrToSvg } from './qr'

const loadModule = () => import('./trustedTypes')

const sampleSvg = () => qrToSvg(encodeQr('https://folder.example/p/jane.folder'), 'QR code for https://folder.example')

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('toTrustedQrSvg', () => {
  it('returns QR markup unchanged when Trusted Types is unavailable', async () => {
    const { toTrustedQrSvg } = await loadModule()
    const svg = sampleSvg()
    expect(toTrustedQrSvg(svg)).toBe(svg)
  })

  it('refuses markup that is not QR output', async () => {
    const { toTrustedQrSvg } = await loadModule()
    expect(() => toTrustedQrSvg('<svg onload="alert(1)"></svg>')).toThrow(TypeError)
    expect(() => toTrustedQrSvg('<img src=x onerror=alert(1)>')).toThrow(TypeError)
  })

  it('creates only the named policy and routes markup through it', async () => {
    const createPolicy = vi.fn((_name: string, rules: { createHTML: (input: string) => string }) => ({
      createHTML: (input: string) => rules.createHTML(input),
    }))
    vi.stubGlobal('trustedTypes', { createPolicy })
    const { toTrustedQrSvg } = await loadModule()

    const svg = sampleSvg()
    expect(toTrustedQrSvg(svg)).toBe(svg)
    expect(toTrustedQrSvg(svg)).toBe(svg)
    expect(createPolicy).toHaveBeenCalledTimes(1)
    expect(createPolicy).toHaveBeenCalledWith('folder-qr-svg', expect.any(Object))
    expect(() => toTrustedQrSvg('<svg onload="alert(1)"></svg>')).toThrow(TypeError)
  })
})

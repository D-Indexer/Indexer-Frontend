import type React from 'react'

export interface TemplateTheme {
  background: string
  fontFamily?: string
  muted: string
  primary: string
  spacingScale?: string
  surface: string
  text: string
}

export interface TemplateThemeDefinition {
  dark: TemplateTheme
  light: TemplateTheme
}

export const templateThemes: Record<number, TemplateThemeDefinition> = {
  // 1: Developer
  1: {
    light: {
      primary: '#0284c7',
      background: '#f8fafc',
      surface: '#ffffff',
      text: '#0f172a',
      muted: '#475569',
      fontFamily: 'ui-monospace, monospace',
      spacingScale: '1rem',
    },
    dark: {
      primary: '#38bdf8',
      background: '#0f172a',
      surface: '#1e293b',
      text: '#f8fafc',
      muted: '#94a3b8',
      fontFamily: 'ui-monospace, monospace',
      spacingScale: '1rem',
    },
  },
  // 2: Designer
  2: {
    light: {
      primary: '#7c3aed',
      background: '#faf5ff',
      surface: '#ffffff',
      text: '#2e1065',
      muted: '#6b21a8',
      fontFamily: 'system-ui, sans-serif',
      spacingScale: '1.25rem',
    },
    dark: {
      primary: '#a78bfa',
      background: '#1e1035',
      surface: '#2d1b4e',
      text: '#f5f3ff',
      muted: '#c4b5fd',
      fontFamily: 'system-ui, sans-serif',
      spacingScale: '1.25rem',
    },
  },
  // 3: Operations
  3: {
    light: {
      primary: '#0f766e',
      background: '#f0fdfa',
      surface: '#ffffff',
      text: '#134e4a',
      muted: '#115e59',
      fontFamily: 'system-ui, sans-serif',
      spacingScale: '1rem',
    },
    dark: {
      primary: '#2dd4bf',
      background: '#042f2e',
      surface: '#115e59',
      text: '#f0fdfa',
      muted: '#99f6e4',
      fontFamily: 'system-ui, sans-serif',
      spacingScale: '1rem',
    },
  },
}

export const getTemplateThemeStyles = (
  templateId: number | null,
  isDark = false,
  accent?: string,
): React.CSSProperties => {
  const def = (templateId && templateThemes[templateId]) || templateThemes[1]
  const theme = isDark ? def.dark : def.light
  const palette = accent ? deriveAccentPalette(accent, templateId) : null
  const primary = palette ? (isDark ? palette.darkAccent : palette.lightAccent) : theme.primary

  return {
    ['--tpl-color-primary' as string]: primary,
    ['--tpl-color-bg' as string]: theme.background,
    ['--tpl-color-surface' as string]: theme.surface,
    ['--tpl-color-text' as string]: theme.text,
    ['--tpl-color-muted' as string]: theme.muted,
    ['--tpl-font-family' as string]: theme.fontFamily ?? 'inherit',
    ['--tpl-spacing-unit' as string]: theme.spacingScale ?? '1rem',
  }
}

/** Computes WCAG 2.1 relative luminance for an sRGB hex color. */
export const getRelativeLuminance = (hex: string): number => {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255

  const srgb = [r, g, b].map((val) => (val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4)))
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2]
}

/** Computes WCAG 2.1 contrast ratio between two hex colors. */
export const getContrastRatio = (foreground: string, background: string): number => {
  const l1 = getRelativeLuminance(foreground)
  const l2 = getRelativeLuminance(background)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

/** WCAG 2.x AA minimum contrast ratio for normal-size text. */
export const AA_CONTRAST_RATIO = 4.5

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** True for `#rgb` / `#rrggbb` (case-insensitive). */
export const isHexColor = (value: string): boolean => HEX_COLOR.test(value.trim())

/** Expands `#abc` to `#aabbcc`; returns null for anything that is not a hex colour. */
export const normalizeHexColor = (value: string): string | null => {
  const trimmed = value.trim()
  if (!HEX_COLOR.test(trimmed)) return null
  const body = trimmed.slice(1).toLowerCase()
  if (body.length === 3) {
    return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`
  }
  return `#${body}`
}

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ]
}

const rgbToHex = (rgb: [number, number, number]): string =>
  `#${rgb
    .map((channel) => {
      const clamped = Math.min(1, Math.max(0, channel))
      return Math.round(clamped * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`

const srgbToLinear = (channel: number) =>
  channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)

const linearToSrgb = (channel: number) =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055

/** sRGB hex → OKLCH (`l` 0..1, `c` >= 0, `h` degrees). */
export const hexToOklch = (hex: string): { l: number; c: number; h: number } => {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const okL = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.sqrt(okA * okA + okB * okB)
  const h = ((Math.atan2(okB, okA) * 180) / Math.PI + 360) % 360
  return { l: okL, c, h }
}

/** OKLCH → sRGB hex, clamping out-of-gamut channels. */
export const oklchToHex = ({ l, c, h }: { l: number; c: number; h: number }): string => {
  const rad = (h * Math.PI) / 180
  const okA = c * Math.cos(rad)
  const okB = c * Math.sin(rad)
  const l_ = l + 0.3963377774 * okA + 0.2158037573 * okB
  const m_ = l - 0.1055613458 * okA - 0.0638541728 * okB
  const s_ = l - 0.0894841775 * okA - 1.291485548 * okB
  const lc = l_ * l_ * l_
  const mc = m_ * m_ * m_
  const sc = s_ * s_ * s_
  const r = 4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc
  const g = -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc
  const b = -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc
  return rgbToHex([linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)])
}

/**
 * Adjusts only the OKLCH lightness of `color` until it reaches `minRatio` against `background`.
 * Returns the original colour when it already passes, or the best achievable variant otherwise.
 */
export const ensureContrast = (color: string, background: string, minRatio = AA_CONTRAST_RATIO): string => {
  const base = normalizeHexColor(color)
  const bg = normalizeHexColor(background)
  if (!base || !bg) return color
  if (getContrastRatio(base, bg) >= minRatio) return base

  const { l, c, h } = hexToOklch(base)
  const bgLuminance = getRelativeLuminance(bg)
  // Move away from the background: lighten on dark backgrounds, darken on light ones.
  const direction = bgLuminance < 0.5 ? 1 : -1
  let best = base
  let bestRatio = getContrastRatio(base, bg)

  for (let step = 1; step <= 100; step += 1) {
    const nextL = Math.min(1, Math.max(0, l + direction * (step / 100)))
    const candidate = oklchToHex({ l: nextL, c, h })
    const ratio = getContrastRatio(candidate, bg)
    if (ratio > bestRatio) {
      best = candidate
      bestRatio = ratio
    }
    if (ratio >= minRatio) return candidate
  }
  return best
}

export interface AccentPalette {
  /** Accent used for links and highlights on the light background. */
  lightAccent: string
  /** Accent used for links and highlights on the dark background. */
  darkAccent: string
  lightContrast: number
  darkContrast: number
}

/** Derives AA-compliant accent variants for both modes from any owner-supplied colour. */
export const deriveAccentPalette = (accent: string, templateId: number | null = null): AccentPalette | null => {
  const normalized = normalizeHexColor(accent)
  if (!normalized) return null
  const def = (templateId && templateThemes[templateId]) || templateThemes[1]
  const lightAccent = ensureContrast(normalized, def.light.background)
  const darkAccent = ensureContrast(normalized, def.dark.background)
  return {
    lightAccent,
    darkAccent,
    lightContrast: getContrastRatio(lightAccent, def.light.background),
    darkContrast: getContrastRatio(darkAccent, def.dark.background),
  }
}

/** Deterministic thumbnail locations for a template, generated into `public/template-previews/`. */
export const TEMPLATE_PREVIEW_DIR = '/template-previews'
export const TEMPLATE_PREVIEW_WIDTHS = [480, 960] as const
export const TEMPLATE_PREVIEW_FORMATS = ['avif', 'webp'] as const

/** Thumbnail frame size (CSS px). Reserved in the card so images that load late cause no layout shift. */
export const TEMPLATE_PREVIEW_SIZE = { width: 480, height: 360 } as const

export const templatePreviewUrl = (templateId: number, width: number, format: (typeof TEMPLATE_PREVIEW_FORMATS)[number]) =>
  `${TEMPLATE_PREVIEW_DIR}/template-${templateId}-${width}.${format}`

export const templatePreviewSrcSet = (templateId: number, format: (typeof TEMPLATE_PREVIEW_FORMATS)[number]) =>
  TEMPLATE_PREVIEW_WIDTHS.map((width) => `${templatePreviewUrl(templateId, width, format)} ${width}w`).join(', ')

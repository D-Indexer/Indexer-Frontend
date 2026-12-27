/**
 * Deterministic locations of the generated template thumbnails in `public/template-previews/`.
 * The generator script and `TemplateCard` both build names through here so they cannot drift.
 */
export const TEMPLATE_PREVIEW_WIDTHS = [480, 960] as const
export const TEMPLATE_PREVIEW_HEIGHT_RATIO = 3 / 4 // every thumbnail is 4:3 (width : height)
export const TEMPLATE_PREVIEW_DIR = '/template-previews'

export type TemplatePreviewFormat = 'avif' | 'webp'

export const templatePreviewPath = (templateId: number, width: number, format: TemplatePreviewFormat): string =>
  `${TEMPLATE_PREVIEW_DIR}/template-${templateId}-${width}.${format}`

export const templatePreviewSrcSet = (templateId: number, format: TemplatePreviewFormat): string =>
  TEMPLATE_PREVIEW_WIDTHS.map((width) => `${templatePreviewPath(templateId, width, format)} ${width}w`).join(', ')

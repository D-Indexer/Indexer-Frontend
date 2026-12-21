import { toTrustedQrSvg } from '@/utils/trustedTypes'

interface TrustedSvgProps {
  /** Must be the output of `qrToSvg`. `toTrustedQrSvg` refuses anything else. */
  svg: string
  className?: string
}

/* eslint-disable no-restricted-syntax -- the single audited `dangerouslySetInnerHTML` sink (issue #378) */
/** Renders QR markup. The only component allowed to use `dangerouslySetInnerHTML`; see `docs/trusted-types.md`. */
export const TrustedSvg = ({ svg, className }: TrustedSvgProps) => (
  <div className={className} dangerouslySetInnerHTML={{ __html: toTrustedQrSvg(svg) }} />
)
/* eslint-enable no-restricted-syntax */

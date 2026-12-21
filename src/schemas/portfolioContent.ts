/**
 * Single source for the portfolio document (`schema_version: 1`, issue #360).
 *
 * `PortfolioContentSchema` is the only definition of the shape. The TypeScript types are inferred from it,
 * `isPortfolioContent` validates against it, and `public/schemas/portfolio-content.v1.json` is generated from it
 * (`src/schemas/portfolioContent.test.ts` fails when the committed file is stale; regenerate with
 * `npm run schema:portfolio`).
 *
 * It is a small descriptor language rather than a schema library: the document only needs the kinds below, and
 * this adds no runtime dependency to the bundle.
 */

type SchemaNode =
  | { readonly type: 'string' }
  | { readonly type: 'integer' }
  | { readonly type: 'const'; readonly value: string | number }
  | { readonly type: 'enum'; readonly values: readonly string[] }
  | { readonly type: 'array'; readonly items: SchemaNode }
  | { readonly type: 'record'; readonly values: SchemaNode }
  | { readonly type: 'optional'; readonly of: SchemaNode }
  | { readonly type: 'object'; readonly properties: Readonly<Record<string, SchemaNode>> }

const str = { type: 'string' } as const
const int = { type: 'integer' } as const
const lit = <const V extends string | number>(value: V) => ({ type: 'const', value }) as const
const oneOf = <const V extends readonly string[]>(values: V) => ({ type: 'enum', values }) as const
const arr = <const I extends SchemaNode>(items: I) => ({ type: 'array', items }) as const
const rec = <const V extends SchemaNode>(values: V) => ({ type: 'record', values }) as const
const opt = <const N extends SchemaNode>(of: N) => ({ type: 'optional', of }) as const
const obj = <const P extends Readonly<Record<string, SchemaNode>>>(properties: P) => ({ type: 'object', properties }) as const

type IsOptional<N> = N extends { readonly type: 'optional' } ? true : false

type InferObject<P> = {
  -readonly [K in keyof P as IsOptional<P[K]> extends true ? never : K]: Infer<P[K]>
} & {
  -readonly [K in keyof P as IsOptional<P[K]> extends true ? K : never]?: Infer<P[K]>
}

type Infer<N> = N extends { readonly type: 'string' }
  ? string
  : N extends { readonly type: 'integer' }
    ? number
    : N extends { readonly type: 'const'; readonly value: infer V }
      ? V
      : N extends { readonly type: 'enum'; readonly values: infer V extends readonly string[] }
        ? V[number]
        : N extends { readonly type: 'array'; readonly items: infer I }
          ? Infer<I>[]
          : N extends { readonly type: 'record'; readonly values: infer V }
            ? Record<string, Infer<V>>
            : N extends { readonly type: 'optional'; readonly of: infer O }
              ? Infer<O>
              : N extends { readonly type: 'object'; readonly properties: infer P }
                ? InferObject<P>
                : never

const PortfolioLinkSchema = obj({
  kind: oneOf(['github', 'linkedin', 'website', 'email', 'other']),
  url: str,
  label: str,
})

/** AES-GCM-256 envelope for private sections (see `services/crypto/privateSections`); the key is never in the document. */
const PrivateSectionsEnvelopeSchema = obj({
  alg: lit('AES-GCM-256'),
  /** base64url, 12 random bytes. */
  iv: str,
  /** base64url, AES-GCM ciphertext including the 16-byte tag. */
  ciphertext: str,
})

/** Owner's detached ed25519 signature (SEP-53 message signing); see `docs/portfolio-signature.md`. */
const PortfolioSignatureSchema = obj({
  alg: lit('ed25519-sep53'),
  /** G-address of the signing key; must equal the owner for the signature to count as the owner's. */
  publicKey: str,
  /** Base64 of the 64-byte ed25519 signature. */
  value: str,
  signedAt: str,
})

export const PortfolioContentSchema = obj({
  schema_version: lit(1),
  folder: str,
  template_id: int,
  name: str,
  headline: str,
  bio: str,
  skills: arr(str),
  links: arr(str),
  /** Structured link metadata; absent in legacy documents. */
  link_meta: opt(arr(PortfolioLinkSchema)),
  /** Free-text content for template-specific fields (e.g. `projects`, `case_studies`). */
  sections: rec(str),
  /** `markdown`: bio and sections use the restricted Markdown subset. Absent on older documents (plain text). */
  content_format: opt(lit('markdown')),
  /** AES-GCM encrypted private sections; the key is only in the owner's share link. */
  private_sections: opt(PrivateSectionsEnvelopeSchema),
  updated_at: str,
  /** Optional owner signature; absent in unsigned and legacy documents (schema_version stays 1). */
  signature: opt(PortfolioSignatureSchema),
})

export type PortfolioLink = Infer<typeof PortfolioLinkSchema>
export type PortfolioLinkKind = PortfolioLink['kind']
export type PrivateSectionsEnvelope = Infer<typeof PrivateSectionsEnvelopeSchema>
export type PortfolioSignature = Infer<typeof PortfolioSignatureSchema>
export type PortfolioContent = Infer<typeof PortfolioContentSchema>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const matches = (node: SchemaNode, value: unknown): boolean => {
  switch (node.type) {
    case 'string':
      return typeof value === 'string'
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value)
    case 'const':
      return value === node.value
    case 'enum':
      return typeof value === 'string' && node.values.includes(value)
    case 'array':
      return Array.isArray(value) && value.every((item) => matches(node.items, item))
    case 'record':
      return isRecord(value) && Object.values(value).every((item) => matches(node.values, item))
    case 'optional':
      return matches(node.of, value)
    case 'object': {
      if (!isRecord(value)) return false
      const fields: Record<string, unknown> = value
      return Object.entries(node.properties).every(
        ([key, child]) => (fields[key] === undefined && child.type === 'optional') || matches(child, fields[key]),
      )
    }
  }
}

/** Structural guard for a portfolio document pinned to IPFS, derived from `PortfolioContentSchema`. */
export const isPortfolioContent = (value: unknown): value is PortfolioContent => matches(PortfolioContentSchema, value)

type JsonSchema = { [key: string]: unknown }

const toJsonSchema = (node: SchemaNode): JsonSchema => {
  switch (node.type) {
    case 'string':
      return { type: 'string' }
    case 'integer':
      return { type: 'integer' }
    case 'const':
      return { const: node.value }
    case 'enum':
      return { type: 'string', enum: [...node.values] }
    case 'array':
      return { type: 'array', items: toJsonSchema(node.items) }
    case 'record':
      return { type: 'object', additionalProperties: toJsonSchema(node.values) }
    case 'optional':
      return toJsonSchema(node.of)
    case 'object': {
      const entries = Object.entries(node.properties)
      const required = entries.filter(([, child]) => child.type !== 'optional').map(([key]) => key)
      return {
        type: 'object',
        properties: Object.fromEntries(entries.map(([key, child]) => [key, toJsonSchema(child)])),
        ...(required.length > 0 ? { required } : {}),
      }
    }
  }
}

/** JSON Schema (draft 2020-12) for the portfolio document; the content of `public/schemas/portfolio-content.v1.json`. */
export const portfolioContentJsonSchema: JsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'PortfolioContent',
  description: 'Portfolio document pinned to IPFS (schema_version 1).',
  ...toJsonSchema(PortfolioContentSchema),
}

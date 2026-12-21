import React, { lazy } from 'react'
import { GenericLayout } from './layouts/GenericLayout'
import type { TemplateRendererProps } from './types'

// Lazy loaded layout chunks
const DeveloperLayout = lazy(() => import('./layouts/DeveloperLayout'))
const DesignerLayout = lazy(() => import('./layouts/DesignerLayout'))
const OperationsLayout = lazy(() => import('./layouts/OperationsLayout'))

export interface TemplateRegistryEntry {
  id: number
  name: string
  /** Renderer version in `major.minor.patch` form. */
  version: string
  supportedSchemaVersions: number[]
  Renderer: React.LazyExoticComponent<React.ComponentType<TemplateRendererProps>> | React.ComponentType<TemplateRendererProps>
}

/** Template id → renderer version → entry. Several versions may coexist so older documents keep their layout. */
export type TemplateRegistry = Map<number, Map<string, TemplateRegistryEntry>>

export interface SemVer {
  major: number
  minor: number
  patch: number
}

/** Major version assumed for documents published before `template_version` was recorded. */
export const LEGACY_TEMPLATE_MAJOR = 1

export const parseSemver = (version: string): SemVer | null => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) return null
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

const compareSemver = (a: SemVer, b: SemVer): number => a.major - b.major || a.minor - b.minor || a.patch - b.patch

export const createTemplateRegistry = (entries: TemplateRegistryEntry[]): TemplateRegistry => {
  const registry: TemplateRegistry = new Map()
  for (const entry of entries) {
    if (!parseSemver(entry.version)) throw new Error(`Template ${entry.id} has an invalid version "${entry.version}".`)
    const versions = registry.get(entry.id) ?? new Map<string, TemplateRegistryEntry>()
    if (versions.has(entry.version)) throw new Error(`Template ${entry.id} version ${entry.version} is registered twice.`)
    versions.set(entry.version, entry)
    registry.set(entry.id, versions)
  }
  return registry
}

export const templateRegistry: TemplateRegistry = createTemplateRegistry([
  {
    id: 1,
    name: 'Developer',
    version: '1.0.0',
    supportedSchemaVersions: [1],
    Renderer: DeveloperLayout,
  },
  {
    id: 2,
    name: 'Designer',
    version: '1.0.0',
    supportedSchemaVersions: [1],
    Renderer: DesignerLayout,
  },
  {
    id: 3,
    name: 'Operations',
    version: '1.0.0',
    supportedSchemaVersions: [1],
    Renderer: OperationsLayout,
  },
])

export interface TemplateResolutionInput {
  templateId: number | null
  /** Renderer version the document was published against (`template_version`); absent on legacy documents. */
  templateVersion?: string | null
  schemaVersion: number
}

/** Major version a document is pinned to, or `null` when its recorded version is malformed. */
const pinnedMajor = (templateVersion: string | null | undefined): number | null => {
  if (!templateVersion) return LEGACY_TEMPLATE_MAJOR
  return parseSemver(templateVersion)?.major ?? null
}

const entriesOf = (registry: TemplateRegistry, templateId: number): Array<{ entry: TemplateRegistryEntry; semver: SemVer }> =>
  [...(registry.get(templateId)?.values() ?? [])].flatMap((entry) => {
    const semver = parseSemver(entry.version)
    return semver ? [{ entry, semver }] : []
  })

/**
 * Picks the renderer for a document: the highest registered version sharing the document's recorded major
 * that supports its schema. Returns `null` when no compatible renderer exists.
 */
export const resolveTemplate = (input: TemplateResolutionInput, registry: TemplateRegistry = templateRegistry): TemplateRegistryEntry | null => {
  if (input.templateId === null) return null
  const major = pinnedMajor(input.templateVersion)
  if (major === null) return null

  let best: { entry: TemplateRegistryEntry; semver: SemVer } | null = null
  for (const candidate of entriesOf(registry, input.templateId)) {
    if (candidate.semver.major !== major) continue
    if (!candidate.entry.supportedSchemaVersions.includes(input.schemaVersion)) continue
    if (!best || compareSemver(candidate.semver, best.semver) > 0) best = candidate
  }
  return best?.entry ?? null
}

/** Highest registered entry for a template with a major newer than the document's pinned major, if any. */
export const newerTemplateMajor = (input: TemplateResolutionInput, registry: TemplateRegistry = templateRegistry): TemplateRegistryEntry | null => {
  if (input.templateId === null) return null
  const major = pinnedMajor(input.templateVersion)
  if (major === null) return null

  let latest: { entry: TemplateRegistryEntry; semver: SemVer } | null = null
  for (const candidate of entriesOf(registry, input.templateId)) {
    if (candidate.semver.major <= major) continue
    if (!latest || compareSemver(candidate.semver, latest.semver) > 0) latest = candidate
  }
  return latest?.entry ?? null
}

export interface TemplateRendering {
  name: string
  /** Renderer version the document is rendered with. */
  version: string
  /** Newer major the owner can upgrade to by re-publishing, if one is registered. */
  upgradeTo: string | null
}

/** What the owner is told about a document's renderer; null when the document falls back to `GenericLayout`. */
export const describeTemplateRendering = (input: TemplateResolutionInput, registry: TemplateRegistry = templateRegistry): TemplateRendering | null => {
  const entry = resolveTemplate(input, registry)
  if (!entry) return null
  return { name: entry.name, version: entry.version, upgradeTo: newerTemplateMajor(input, registry)?.version ?? null }
}

/** Version recorded in newly published documents: the highest registered version of the template. */
export const latestTemplateVersion = (templateId: number, registry: TemplateRegistry = templateRegistry): string | null => {
  let latest: { entry: TemplateRegistryEntry; semver: SemVer } | null = null
  for (const candidate of entriesOf(registry, templateId)) {
    if (!latest || compareSemver(candidate.semver, latest.semver) > 0) latest = candidate
  }
  return latest?.entry.version ?? null
}

export const getTemplateRenderer = (
  input: TemplateResolutionInput,
): React.LazyExoticComponent<React.ComponentType<TemplateRendererProps>> | React.ComponentType<TemplateRendererProps> => {
  return resolveTemplate(input)?.Renderer ?? GenericLayout
}

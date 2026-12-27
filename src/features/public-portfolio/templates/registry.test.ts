import { describe, expect, it } from 'vitest'
import { GenericLayout } from './layouts/GenericLayout'
import {
  createTemplateRegistry,
  describeTemplateRendering,
  getTemplateRenderer,
  latestTemplateVersion,
  newerTemplateMajor,
  parseSemver,
  resolveTemplate,
  templateRegistry,
  type TemplateRegistryEntry,
} from './registry'

const Renderer = GenericLayout

const entry = (id: number, version: string, supportedSchemaVersions = [1]): TemplateRegistryEntry => ({
  id,
  name: `Template ${id}`,
  version,
  supportedSchemaVersions,
  Renderer,
})

const registry = createTemplateRegistry([
  entry(1, '1.0.0'),
  entry(1, '1.2.0'),
  entry(1, '1.10.0'),
  entry(1, '2.0.0'),
  entry(1, '3.0.0', [2]),
])

describe('parseSemver', () => {
  it('parses major.minor.patch versions', () => {
    expect(parseSemver('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 })
  })

  it.each(['1', '1.2', '1.2.3.4', 'v1.2.3', '1.x.0', ''])('rejects %j', (version) => {
    expect(parseSemver(version)).toBeNull()
  })
})

describe('createTemplateRegistry', () => {
  it('rejects invalid versions', () => {
    expect(() => createTemplateRegistry([entry(1, 'latest')])).toThrow(/invalid version/)
  })

  it('rejects the same version registered twice', () => {
    expect(() => createTemplateRegistry([entry(1, '1.0.0'), entry(1, '1.0.0')])).toThrow(/registered twice/)
  })

  it('keeps several versions per template id', () => {
    expect([...(registry.get(1)?.keys() ?? [])]).toEqual(['1.0.0', '1.2.0', '1.10.0', '2.0.0', '3.0.0'])
  })
})

describe('resolveTemplate', () => {
  const schemaVersion = 1

  it('pins a document to its recorded major and picks the highest compatible minor', () => {
    expect(resolveTemplate({ templateId: 1, templateVersion: '1.0.0', schemaVersion }, registry)?.version).toBe('1.10.0')
    expect(resolveTemplate({ templateId: 1, templateVersion: '1.2.0', schemaVersion }, registry)?.version).toBe('1.10.0')
    expect(resolveTemplate({ templateId: 1, templateVersion: '2.0.0', schemaVersion }, registry)?.version).toBe('2.0.0')
  })

  it('compares minors numerically, not lexically', () => {
    const sameMajor = createTemplateRegistry([entry(1, '1.9.0'), entry(1, '1.10.0')])
    expect(resolveTemplate({ templateId: 1, templateVersion: '1.0.0', schemaVersion }, sameMajor)?.version).toBe('1.10.0')
  })

  it('treats documents without a recorded version as major 1', () => {
    expect(resolveTemplate({ templateId: 1, schemaVersion }, registry)?.version).toBe('1.10.0')
    expect(resolveTemplate({ templateId: 1, templateVersion: null, schemaVersion }, registry)?.version).toBe('1.10.0')
  })

  it('returns null when no renderer shares the recorded major', () => {
    const onlyV2 = createTemplateRegistry([entry(1, '2.0.0')])
    expect(resolveTemplate({ templateId: 1, templateVersion: '1.0.0', schemaVersion }, onlyV2)).toBeNull()
  })

  it('returns null for a malformed recorded version', () => {
    expect(resolveTemplate({ templateId: 1, templateVersion: 'banana', schemaVersion }, registry)).toBeNull()
  })

  it('returns null when the schema version is unsupported by every candidate', () => {
    expect(resolveTemplate({ templateId: 1, templateVersion: '3.0.0', schemaVersion }, registry)).toBeNull()
  })

  it('returns null for unknown templates and null template ids', () => {
    expect(resolveTemplate({ templateId: 99, templateVersion: '1.0.0', schemaVersion }, registry)).toBeNull()
    expect(resolveTemplate({ templateId: null, templateVersion: '1.0.0', schemaVersion }, registry)).toBeNull()
  })
})

describe('getTemplateRenderer', () => {
  it('falls back to GenericLayout for an incompatible schema', () => {
    expect(getTemplateRenderer({ templateId: 3, templateVersion: '1.0.0', schemaVersion: 99 })).toBe(GenericLayout)
  })

  it('falls back to GenericLayout for an unknown template', () => {
    expect(getTemplateRenderer({ templateId: 9999, schemaVersion: 1 })).toBe(GenericLayout)
  })

  it('uses the built-in registry for first-party templates', () => {
    expect(getTemplateRenderer({ templateId: 1, templateVersion: '1.0.0', schemaVersion: 1 })).toBe(
      templateRegistry.get(1)?.get('1.0.0')?.Renderer,
    )
  })
})

describe('newerTemplateMajor', () => {
  it('reports the highest newer major for a pinned document', () => {
    expect(newerTemplateMajor({ templateId: 1, templateVersion: '1.2.0', schemaVersion: 1 }, registry)?.version).toBe('3.0.0')
  })

  it('returns null when the document already uses the newest major', () => {
    const v1Only = createTemplateRegistry([entry(1, '1.0.0'), entry(1, '1.5.0')])
    expect(newerTemplateMajor({ templateId: 1, templateVersion: '1.0.0', schemaVersion: 1 }, v1Only)).toBeNull()
  })

  it('returns null for malformed versions and unknown templates', () => {
    expect(newerTemplateMajor({ templateId: 1, templateVersion: 'x', schemaVersion: 1 }, registry)).toBeNull()
    expect(newerTemplateMajor({ templateId: 7, templateVersion: '1.0.0', schemaVersion: 1 }, registry)).toBeNull()
  })
})

describe('latestTemplateVersion', () => {
  it('returns the highest registered version of a template', () => {
    expect(latestTemplateVersion(1, registry)).toBe('3.0.0')
  })

  it('returns null for an unregistered template', () => {
    expect(latestTemplateVersion(42, registry)).toBeNull()
  })
})

describe('describeTemplateRendering', () => {
  it('describes the renderer and any upgrade for an owner prompt', () => {
    expect(describeTemplateRendering({ templateId: 1, templateVersion: '1.0.0', schemaVersion: 1 }, registry)).toEqual({
      name: 'Template 1',
      version: '1.10.0',
      upgradeTo: '3.0.0',
    })
  })

  it('returns null when the document falls back to GenericLayout', () => {
    expect(describeTemplateRendering({ templateId: 42, schemaVersion: 1 }, registry)).toBeNull()
  })
})

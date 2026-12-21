import { afterEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/config/routes'

/** `devToolsEnabled` is read at module load, so each case re-imports the routing module under its own env. */
const loadRoutePaths = async (env: { dev: boolean; devToolsFlag?: string }) => {
  vi.resetModules()
  vi.stubEnv('DEV', env.dev)
  vi.stubEnv('VITE_DEV_TOOLS', env.devToolsFlag ?? '')
  const module = await import('./routeDefinitions')
  return { paths: module.routeDefinitions.map((route) => route.path), devToolsEnabled: module.devToolsEnabled }
}

describe('developer contract playground route', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is absent from production builds by default', async () => {
    const { paths, devToolsEnabled } = await loadRoutePaths({ dev: false })
    expect(devToolsEnabled).toBe(false)
    expect(paths).not.toContain(appRoutes.devContract)
  })

  it('is mounted in production builds when VITE_DEV_TOOLS=true', async () => {
    const { paths, devToolsEnabled } = await loadRoutePaths({ dev: false, devToolsFlag: 'true' })
    expect(devToolsEnabled).toBe(true)
    expect(paths).toContain(appRoutes.devContract)
  })

  it('ignores flag values other than "true"', async () => {
    const { paths } = await loadRoutePaths({ dev: false, devToolsFlag: '1' })
    expect(paths).not.toContain(appRoutes.devContract)
  })

  it('is mounted in development builds', async () => {
    const { paths } = await loadRoutePaths({ dev: true })
    expect(paths).toContain(appRoutes.devContract)
  })
})

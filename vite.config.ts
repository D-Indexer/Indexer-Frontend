/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import path from 'path'
import { readFileSync } from 'fs'

// The app version shown in the footer comes from package.json, which release-please bumps.
const { version } = JSON.parse(readFileSync(path.resolve(__dirname, './package.json'), 'utf8')) as { version: string }

/**
 * Reproducible builds (issue #243).
 *
 * `SOURCE_DATE_EPOCH` pins every timestamp Vite/rollup can emit, and the commit
 * is read from git (or `BUILD_COMMIT` in CI) so two builds of the same commit
 * are byte-identical. See docs/build-provenance.md.
 */
const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH || '0'

const readCommit = () => {
  if (process.env.BUILD_COMMIT) return process.env.BUILD_COMMIT.trim()
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

const buildCommit = readCommit()

/**
 * Build time recorded in `version.json`. With `SOURCE_DATE_EPOCH` set it is that fixed instant,
 * so reproducible builds stay byte-identical; otherwise it is the current time.
 */
const builtAt = process.env.SOURCE_DATE_EPOCH
  ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
  : new Date().toISOString()

/**
 * Emits `version.json` (commit and build time) next to `index.html`. The running app compares
 * it with its own commit after a chunk-load failure (issue #386, `src/utils/lazyWithRecovery.ts`).
 */
const emitVersionJson = (): Plugin => ({
  name: 'emit-version-json',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: `${JSON.stringify({ commit: buildCommit, builtAt }, null, 2)}\n`,
    })
  },
})

export default defineConfig({
  // Relative asset paths so the bundle works from any gateway path (`/ipfs/<cid>/`).
  base: './',
  plugins: [react(), emitVersionJson()],
  define: {
    __BUILD_COMMIT__: JSON.stringify(buildCommit),
  },
  build: {
    // Hidden source maps are uploaded to the error reporter at release and are
    // not referenced from the shipped bundles.
    sourcemap: 'hidden',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // Indexer-Backend listens on 3000 by default, so the dev server uses Vite's default port.
    port: 5173,
  },
  test: {
    // Vitest projects (issue #337): pure logic runs in Node, UI runs in jsdom.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: [
            'src/services/**/*.{test,spec}.{ts,tsx}',
            'src/utils/**/*.{test,spec}.{ts,tsx}',
            'src/config/**/*.{test,spec}.{ts,tsx}',
          ],
          setupFiles: ['./src/testing/setup.node.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
          exclude: [
            'src/services/**',
            'src/utils/**',
            'src/config/**',
          ],
          setupFiles: ['./src/testing/setup.ts'],
        },
      },
    ],
    css: false,
    restoreMocks: true,
    // JUnit reports feed the flaky-test detector (issue #406).
    reporters: process.env.CI ? ['default', 'junit'] : ['default'],
    outputFile: { junit: './reports/vitest-junit.xml' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/testing/**',
        'src/data/fixtures/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
      thresholds: {
        'src/services/**': {
          lines: 90,
          branches: 90,
        },
        'src/features/**': {
          lines: 70,
          branches: 70,
        },
      },
    },
  },
})

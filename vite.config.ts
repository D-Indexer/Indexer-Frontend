/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'path'
import { existsSync, readFileSync, writeFileSync } from 'fs'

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

const sha384 = (file: string) => `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}`

/**
 * Subresource Integrity for the app bundle (issue #379).
 *
 * Runs once the bundle is written, when every hash is final:
 * - every local `.js`/`.css` `<script>`/`<link>` in index.html gets `integrity` + `crossorigin`;
 * - an import map with `integrity` entries for every emitted `.js` chunk, so lazily loaded
 *   chunks (dynamic `import()`) are verified as well.
 * `scripts/verify-sri.mjs` re-checks the result. See docs/subresource-integrity.md for browser support.
 */
const subresourceIntegrity = (): Plugin => ({
  name: 'folder-subresource-integrity',
  apply: 'build',
  writeBundle(options, bundle) {
    const dir = path.resolve(options.dir ?? 'dist')
    const indexPath = path.join(dir, 'index.html')
    let html = readFileSync(indexPath, 'utf8')

    html = html.replace(/<(script|link)\b[^>]*>/g, (tag) => {
      const ref = tag.match(/\s(?:src|href)="([^"]+)"/)?.[1]
      if (!ref || !/\.(js|css)$/.test(ref.split(/[?#]/)[0])) return tag
      const file = path.join(dir, ref.split(/[?#]/)[0].replace(/^\.?\//, ''))
      if (!existsSync(file) || tag.includes(' integrity=')) return tag
      const crossorigin = /\scrossorigin\b/.test(tag) ? '' : ' crossorigin'
      return tag.replace(/\s*\/?>$/, (end) => `${crossorigin} integrity="${sha384(file)}"${end}`)
    })

    const integrity = Object.fromEntries(
      Object.keys(bundle)
        .filter((fileName) => fileName.endsWith('.js'))
        .sort()
        .map((fileName) => [`./${fileName}`, sha384(path.join(dir, fileName))]),
    )
    const importMap = `<script type="importmap">${JSON.stringify({ integrity })}</script>`
    // Import maps must precede every module script, so they go first in <head>.
    html = html.replace('<head>', () => `<head>\n    ${importMap}`)

    writeFileSync(indexPath, html)
  },
})

export default defineConfig({
  // Relative asset paths so the bundle works from any gateway path (`/ipfs/<cid>/`).
  base: './',
  plugins: [react(), subresourceIntegrity()],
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
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
    css: false,
    restoreMocks: true,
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

#!/usr/bin/env node
// Root-level hygiene check (issue #335): only allow-listed files may live at the repo root.
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const ALLOWED = new Set([
  '.env.example',
  '.eslintrc.cjs',
  '.gitignore',
  '.gitleaks.toml',
  '.prettierignore',
  '.prettierrc.json',
  '.release-please-manifest.json',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'README.md',
  'commitlint.config.cjs',
  'contract.lock.json',
  'index.html',
  'knip.json',
  'package.json',
  'package-lock.json',
  'playwright.config.ts',
  'release-please-config.json',
  'stryker.config.json',
  'tsconfig.app.json',
  'tsconfig.base.json',
  'tsconfig.e2e.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.scripts.json',
  'tsconfig.storybook.json',
  'tsconfig.test.json',
  'typedoc.json',
  'vite.config.ts',
  'vite.embed.config.ts',
])

const ALLOWED_DIRS = new Set(['.git', '.github', '.storybook', 'docs', 'node_modules', 'public', 'scripts', 'src'])

const entries = readdirSync(root, { withFileTypes: true })
const offenders = entries
  .filter((entry) => (entry.isDirectory() ? !ALLOWED_DIRS.has(entry.name) : !ALLOWED.has(entry.name)))
  .map((entry) => entry.name)
  .sort()

if (offenders.length > 0) {
  console.error('Unexpected root-level entries (add to scripts/check-root-files.mjs allowlist or move them):')
  for (const name of offenders) console.error(`  - ${name}`)
  process.exit(1)
}

console.log('Root directory contains only allow-listed entries.')

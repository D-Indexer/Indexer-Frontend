// Re-hashes the built app and checks its Subresource Integrity metadata (issue #379).
// Every local .js/.css reference in index.html must carry a matching `integrity` attribute, and every
// emitted .js chunk must have a matching entry in the import map (covers lazily loaded chunks).
// Usage: node scripts/verify-sri.mjs [dist]
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const dir = path.resolve(process.argv[2] ?? 'dist')
const indexPath = path.join(dir, 'index.html')
// Written by the dev container / docker compose at deploy time, so it is not part of the build.
const RUNTIME_GENERATED = new Set(['runtime-config.js'])

const errors = []
const sha384 = (file) => `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}`
const fileFor = (ref) => path.join(dir, ref.split(/[?#]/)[0].replace(/^\.?\//, ''))

if (!existsSync(indexPath)) {
  console.error(`verify-sri: ${indexPath} not found; run \`npm run build\` first.`)
  process.exit(1)
}
const html = readFileSync(indexPath, 'utf8')

let taggedCount = 0
for (const [tag] of html.matchAll(/<(script|link)\b[^>]*>/g)) {
  const ref = tag.match(/\s(?:src|href)="([^"]+)"/)?.[1]
  if (!ref || !/\.(js|css)$/.test(ref.split(/[?#]/)[0])) continue
  const file = fileFor(ref)
  if (!existsSync(file)) {
    if (!RUNTIME_GENERATED.has(path.basename(ref))) errors.push(`${ref}: referenced by index.html but missing from ${dir}`)
    continue
  }
  taggedCount++
  const expected = tag.match(/\sintegrity="([^"]+)"/)?.[1]
  if (!expected) errors.push(`${ref}: missing integrity attribute`)
  else if (expected !== sha384(file)) errors.push(`${ref}: integrity attribute does not match file contents`)
  if (!/\scrossorigin\b/.test(tag)) errors.push(`${ref}: missing crossorigin attribute`)
}

const importMapMatch = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)
let integrity = {}
if (!importMapMatch) {
  errors.push('index.html: no import map with integrity entries')
} else {
  try {
    integrity = JSON.parse(importMapMatch[1]).integrity ?? {}
  } catch (error) {
    errors.push(`index.html: import map is not valid JSON (${error.message})`)
  }
}

for (const [key, expected] of Object.entries(integrity)) {
  const file = fileFor(key)
  if (!existsSync(file)) errors.push(`${key}: import map entry points to a missing file`)
  else if (expected !== sha384(file)) errors.push(`${key}: import map integrity does not match file contents`)
}

const jsChunks = readdirSync(dir, { recursive: true })
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => file.endsWith('.js'))
for (const file of jsChunks) {
  if (!(`./${file}` in integrity)) errors.push(`${file}: not covered by the import map integrity`)
}

if (errors.length > 0) {
  console.error(`verify-sri: ${errors.length} problem(s) in ${dir}:`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}
console.log(`verify-sri: ${taggedCount} tagged references and ${jsChunks.length} JS chunks verified in ${dir}`)

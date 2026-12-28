// Reports the gzip size and SRI hash of the embed bundles (and fails if EMBED_MAX_GZIP_KB is exceeded).
import { readFileSync, appendFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const files = ['dist-embed/folder-verify.js', 'dist-embed/folder-verify.iife.js']
const lines = []
let overBudget = false
const max = Number(process.env.EMBED_MAX_GZIP_KB)

for (const file of files) {
  const raw = readFileSync(file)
  const gzipKb = gzipSync(raw).length / 1024
  const sri = `sha384-${createHash('sha384').update(raw).digest('base64')}`
  lines.push(`${file.split('/').pop()}: ${(raw.length / 1024).toFixed(1)} KB raw, ${gzipKb.toFixed(1)} KB gzip, ${sri}`)
  if (max && gzipKb > max) overBudget = true
}

const body = lines.join('\n')
console.log(body)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Embed bundle size\n${body}\n`)
if (overBudget) {
  console.error(`Embed bundle exceeds the ${max} KB gzip budget.`)
  process.exit(1)
}

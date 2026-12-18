import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const catalogFile = path.join(rootDir, 'src/services/errors/catalog.ts')
const helpDir = path.join(rootDir, 'docs/help')
const outFile = path.join(rootDir, 'src/data/helpIndex.json')

const content = fs.readFileSync(catalogFile, 'utf8')
const regex =
  /'([A-Z0-9-]+)':\s*\{[\s\S]*?code:\s*'([^']+)'[\s\S]*?name:\s*'([^']+)'[\s\S]*?category:\s*'([^']+)'[\s\S]*?message:\s*'([^']+)'[\s\S]*?actionableStep:\s*'([^']+)'[\s\S]*?docsAnchor:\s*'([^']+)'/g

const errors = []
let match
while ((match = regex.exec(content)) !== null) {
  errors.push({
    code: match[2],
    name: match[3],
    category: match[4],
    message: match[5],
    actionableStep: match[6],
    docsAnchor: match[7],
  })
}

const readArticle = (file) => {
  const raw = fs.readFileSync(file, 'utf8')
  const titleMatch = raw.match(/^#\s+(.+)$/m)
  return { title: titleMatch ? titleMatch[1].trim() : path.basename(file, '.md'), body: raw.trim() }
}

const conceptFiles = fs.existsSync(helpDir)
  ? fs
      .readdirSync(helpDir)
      .filter((name) => name.endsWith('.md'))
      .sort()
  : []

const concepts = conceptFiles.map((name) => {
  const slug = name.replace(/\.md$/, '')
  const { title, body } = readArticle(path.join(helpDir, name))
  return { slug, title, body }
})

const missing = errors.filter((entry) => !concepts.some((c) => c.slug === entry.docsAnchor))
if (missing.length > 0) {
  console.error(
    `Help index generation failed: missing docs/help/<anchor>.md for ${missing.length} catalog error(s):\n` +
      missing.map((entry) => `  - ${entry.code} (docs/help/${entry.docsAnchor}.md)`).join('\n'),
  )
  process.exit(1)
}

const index = {
  generatedBy: 'scripts/gen-help-index.mjs',
  errors: errors.map((entry) => ({
    ...entry,
    slug: entry.docsAnchor,
  })),
  concepts,
}

fs.writeFileSync(outFile, `${JSON.stringify(index, null, 2)}\n`)
console.log(`Generated src/data/helpIndex.json with ${index.errors.length} errors and ${concepts.length} articles.`)

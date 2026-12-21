// Verifies that every file under src/ is matched by a rule in .github/CODEOWNERS.
// Exits non-zero when a file (e.g. a new top-level src/ folder) has no owner.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const codeownersPath = join(root, '.github', 'CODEOWNERS')

/** Convert a CODEOWNERS pattern to a RegExp, following GitHub's documented rules. */
function patternToRegExp(pattern) {
  const anchored = pattern.startsWith('/')
  const body = anchored ? pattern.slice(1) : pattern
  const dirOnly = body.endsWith('/')
  const trimmed = dirOnly ? body.slice(0, -1) : body

  let re = ''
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]
    if (ch === '*') {
      if (trimmed[i + 1] === '*') {
        re += '.*'
        i += 1
      } else {
        re += '[^/]*'
      }
    } else if (ch === '?') {
      re += '[^/]'
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }

  // A pattern without a slash matches at any depth; with a slash it is anchored to the root.
  const prefix = anchored || trimmed.includes('/') ? '^' : '(^|.*/)'
  const suffix = dirOnly ? '/.*$' : '$'
  return new RegExp(prefix + re + suffix)
}

function parseCodeowners(text) {
  const rules = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (!line) continue
    const [pattern, ...owners] = line.split(/\s+/)
    if (!pattern || owners.length === 0) continue
    rules.push({ pattern, owners, regex: patternToRegExp(pattern) })
  }
  return rules
}

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

const rules = parseCodeowners(readFileSync(codeownersPath, 'utf8'))
const srcDir = join(root, 'src')
const files = walk(srcDir).map((f) => relative(root, f).split(sep).join('/'))

const unowned = []
for (const file of files) {
  const matched = rules.filter((rule) => rule.regex.test(file))
  if (matched.length === 0) unowned.push(file)
}

if (unowned.length > 0) {
  console.error(`CODEOWNERS coverage check failed: ${unowned.length} file(s) under src/ have no owner.`)
  for (const file of unowned) console.error(`  - ${file}`)
  console.error('Add a rule to .github/CODEOWNERS covering these paths.')
  process.exit(1)
}

console.log(`CODEOWNERS covers all ${files.length} files under src/.`)

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const toursDir = join(root, '.tours')

const tours = readdirSync(toursDir).filter((name) => name.endsWith('.tour'))
if (tours.length === 0) {
  console.error('No .tour files found in .tours/')
  process.exit(1)
}

let failures = 0
let checked = 0

for (const tour of tours) {
  const path = join(toursDir, tour)
  let steps
  try {
    steps = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    console.error(`${tour}: invalid JSON (${error.message})`)
    failures += 1
    continue
  }
  if (!Array.isArray(steps)) {
    console.error(`${tour}: expected a JSON array of steps`)
    failures += 1
    continue
  }
  if (steps.length < 10 || steps.length > 20) {
    console.error(`${tour}: expected 10-20 steps, found ${steps.length}`)
    failures += 1
  }
  steps.forEach((step, index) => {
    const label = `${tour} step ${index + 1}`
    const file = step?.file
    const pattern = step?.pattern
    if (typeof file !== 'string' || file.length === 0) {
      console.error(`${label}: missing "file"`)
      failures += 1
      return
    }
    if (typeof pattern !== 'string' || pattern.length === 0) {
      console.error(`${label}: missing "pattern"`)
      failures += 1
      return
    }
    let source
    try {
      source = readFileSync(join(root, file), 'utf8')
    } catch {
      console.error(`${label}: file not found: ${file}`)
      failures += 1
      return
    }
    let regex
    try {
      regex = new RegExp(pattern)
    } catch (error) {
      console.error(`${label}: invalid pattern (${error.message})`)
      failures += 1
      return
    }
    checked += 1
    if (!regex.test(source)) {
      console.error(`${label}: pattern not found in ${file}: ${pattern}`)
      failures += 1
    }
  })
}

if (failures > 0) {
  console.error(`\n${failures} tour anchor problem(s) found.`)
  process.exit(1)
}
console.log(`Validated ${checked} anchors across ${tours.length} tours.`)

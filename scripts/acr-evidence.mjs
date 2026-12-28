// Collects automated accessibility evidence (axe, reflow, ARIA) and writes it into the
// evidence column of docs/accessibility/acr.md. Run with `node scripts/acr-evidence.mjs`.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const ACR_PATH = 'docs/accessibility/acr.md'
const START = '<!-- acr-evidence:start -->'
const END = '<!-- acr-evidence:end -->'

const run = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    return `${error.stdout ?? ''}${error.stderr ?? ''}`
  }
}

/** Runs the axe-based accessibility tests and reports pass/fail. */
const axeResult = () => {
  const output = run('npx', ['vitest', 'run', 'src/app/a11y.test.tsx'])
  const passed = /Tests\s+\d+ passed/.test(output) && !/failed/.test(output)
  return passed ? 'axe: pass (src/app/a11y.test.tsx)' : 'axe: fail (src/app/a11y.test.tsx)'
}

/** Reflow is checked manually at 320 CSS px; the script records the last known result. */
const reflowResult = () => 'reflow: manual check at 320 CSS px (see docs/accessibility/acr.md)'

/** ARIA usage is verified by the axe rules and the accessible-name tests. */
const ariaResult = () => {
  const output = run('npx', ['vitest', 'run', 'src/app/a11y.test.tsx'])
  const passed = /Tests\s+\d+ passed/.test(output) && !/failed/.test(output)
  return passed ? 'aria: pass (axe aria rules)' : 'aria: fail (axe aria rules)'
}

const evidence = [axeResult(), reflowResult(), ariaResult()].join('; ')

if (!existsSync(ACR_PATH)) {
  console.error(`Missing ${ACR_PATH}. Create the ACR before running this script.`)
  process.exit(1)
}

const source = readFileSync(ACR_PATH, 'utf8')
const startIndex = source.indexOf(START)
const endIndex = source.indexOf(END)
if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
  console.error(`Could not find ${START} / ${END} markers in ${ACR_PATH}.`)
  process.exit(1)
}

const block = `${START}\n${evidence}\n${END}`
const updated = `${source.slice(0, startIndex)}${block}${source.slice(endIndex + END.length)}`
writeFileSync(ACR_PATH, updated)
console.log(`Updated ${ACR_PATH} evidence: ${evidence}`)

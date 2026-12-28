#!/usr/bin/env node
// Bisects first-parent merges on main since the `last-green` tag to find the
// merge that introduced a regression. Prints a JSON report to stdout.
//
// Usage: node scripts/bisect-main.mjs [--base <ref>] [--head <ref>] [--cmd "<shell command>"]
import { execFileSync } from 'node:child_process'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf(name)
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback
}

const base = getArg('--base', 'last-green')
const head = getArg('--head', 'HEAD')
const cmd = getArg('--cmd', 'npm run typecheck && npm run lint && npm test && npm run build')

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()

const run = (ref) => {
  try {
    execFileSync('git', ['checkout', '--quiet', '--detach', ref], { stdio: 'ignore' })
    execFileSync('sh', ['-c', cmd], { encoding: 'utf8', stdio: 'pipe' })
    return { ok: true, output: '' }
  } catch (err) {
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim()
    return { ok: false, output: out }
  }
}

const report = (data) => {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`)
}

let baseRef = base
try {
  git('rev-parse', '--verify', `${base}^{commit}`)
} catch {
  // No last-green tag yet: fall back to the first commit on main.
  baseRef = git('rev-list', '--max-parents=0', head).split('\n')[0]
}

const merges = git('rev-list', '--first-parent', '--reverse', `${baseRef}..${head}`)
  .split('\n')
  .filter(Boolean)

if (merges.length === 0) {
  report({ status: 'no-commits', base: baseRef, head, culprit: null })
  process.exit(0)
}

const headResult = run(head)
if (headResult.ok) {
  report({ status: 'green', base: baseRef, head, culprit: null })
  process.exit(0)
}

// Binary search over first-parent commits; invariant: `bad` fails, `good` passes.
let good = baseRef
let bad = head
let lo = 0
let hi = merges.length - 1
let lastOutput = headResult.output

while (lo <= hi) {
  const mid = Math.floor((lo + hi) / 2)
  const candidate = merges[mid]
  const result = run(candidate)
  if (result.ok) {
    good = candidate
    lo = mid + 1
  } else {
    bad = candidate
    lastOutput = result.output
    hi = mid - 1
  }
}

const subject = git('log', '-1', '--format=%s', bad)
const prMatch = subject.match(/\(#(\d+)\)/)
const pr = prMatch ? Number(prMatch[1]) : null

report({
  status: 'regression',
  base: baseRef,
  head,
  culprit: {
    sha: bad,
    subject,
    pr,
    previousGood: good,
    output: lastOutput.slice(-4000),
  },
})

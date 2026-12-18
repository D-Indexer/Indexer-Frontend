#!/usr/bin/env node
/**
 * Flaky-test detection and quarantine (issue #406).
 *
 * Reads JUnit XML reports emitted by Vitest and Playwright, aggregates them per
 * (commit, test) and flags tests that both passed and failed on the same commit.
 * Also validates `quarantine.json`: every entry needs an issue link and an expiry
 * date, and an expired entry fails the run.
 *
 * Usage:
 *   node scripts/flaky-tests.mjs --reports reports --out reports/flaky.json
 *   node scripts/flaky-tests.mjs --quarantine quarantine.json --now 2026-01-01
 */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const ISSUE_URL = /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Minimal JUnit XML parser: returns [{ name, status }] for every testcase. */
export function parseJUnit(xml) {
  const cases = []
  const testcase = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g
  let match
  while ((match = testcase.exec(xml)) !== null) {
    const attrs = match[1]
    const body = match[3] ?? ''
    const name = /name="([^"]*)"/.exec(attrs)?.[1] ?? 'unknown'
    const classname = /classname="([^"]*)"/.exec(attrs)?.[1] ?? ''
    const id = classname ? `${classname} > ${name}` : name
    const failed = /<(failure|error)\b/.test(body)
    const skipped = /<skipped\b/.test(body)
    cases.push({ name: id, status: failed ? 'failed' : skipped ? 'skipped' : 'passed' })
  }
  return cases
}

/** Collect every *.xml report under a directory (recursively). */
export function collectReports(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...collectReports(full))
    else if (entry.endsWith('.xml')) out.push(full)
  }
  return out
}

/**
 * Aggregate per-test outcomes for one commit. A test is flaky when it has at
 * least one pass and at least one failure on the same commit.
 */
export function detectFlakes(cases) {
  const byTest = new Map()
  for (const { name, status } of cases) {
    if (status === 'skipped') continue
    const entry = byTest.get(name) ?? { passed: 0, failed: 0 }
    if (status === 'passed') entry.passed += 1
    else entry.failed += 1
    byTest.set(name, entry)
  }
  const flakes = []
  for (const [name, { passed, failed }] of byTest) {
    if (passed > 0 && failed > 0) flakes.push({ name, passed, failed })
  }
  return flakes.sort((a, b) => a.name.localeCompare(b.name))
}

/** Validate quarantine entries; returns a list of human-readable problems. */
export function validateQuarantine(entries, now = new Date()) {
  const problems = []
  if (!Array.isArray(entries)) return ['quarantine.json must be a JSON array']
  const today = now.toISOString().slice(0, 10)
  entries.forEach((entry, index) => {
    const label = entry?.test ?? `entry #${index}`
    if (!entry || typeof entry.test !== 'string' || !entry.test) {
      problems.push(`${label}: missing "test" name`)
    }
    if (typeof entry?.issue !== 'string' || !ISSUE_URL.test(entry.issue)) {
      problems.push(`${label}: "issue" must be a GitHub issue URL`)
    }
    if (typeof entry?.expires !== 'string' || !DATE.test(entry.expires)) {
      problems.push(`${label}: "expires" must be a YYYY-MM-DD date`)
    } else if (entry.expires < today) {
      problems.push(`${label}: quarantine expired on ${entry.expires}`)
    }
  })
  return problems
}

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`)
  return index === -1 ? fallback : process.argv[index + 1]
}

function main() {
  const quarantinePath = arg('quarantine', 'quarantine.json')
  const now = arg('now', new Date().toISOString().slice(0, 10))
  let failed = false

  if (existsSync(quarantinePath)) {
    const entries = JSON.parse(readFileSync(quarantinePath, 'utf8'))
    const problems = validateQuarantine(entries, new Date(`${now}T00:00:00Z`))
    for (const problem of problems) console.error(`::error::quarantine: ${problem}`)
    if (problems.length) failed = true
  }

  const reportsDir = arg('reports', 'reports')
  const cases = collectReports(reportsDir).flatMap((file) =>
    parseJUnit(readFileSync(file, 'utf8')),
  )
  const flakes = detectFlakes(cases)
  const out = arg('out', join(reportsDir, 'flaky.json'))
  mkdirSync(dirname(resolve(out)), { recursive: true })
  writeFileSync(out, `${JSON.stringify({ commit: process.env.GITHUB_SHA ?? null, flakes }, null, 2)}\n`)
  for (const flake of flakes) {
    console.log(`::warning::flaky test: ${flake.name} (${flake.passed} pass / ${flake.failed} fail)`)
  }
  console.log(`flaky-tests: ${cases.length} cases, ${flakes.length} flaky -> ${out}`)
  if (failed) process.exit(1)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  main()
}

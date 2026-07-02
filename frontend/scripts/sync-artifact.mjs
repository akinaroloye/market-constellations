// Copies the canonical Phase 2 backend artifacts into gitignored generated
// files the frontend bundles. The backend artifacts remain the single
// source of truth; these copies are build products.
//
// Syncs two artifacts:
//   • snapshot-*.json  -> snapshot.generated.json   (single window, Phase 2B)
//   • series-*.json    -> series.generated.json     (rolling history, Phase 2C)
//
// The series is the replay backbone. It is OPTIONAL until first generated,
// so a fresh checkout without a built series still passes tests.
//
// Run automatically via predev / prebuild / pretest.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontendRoot = resolve(here, '..')
const backendArtifacts = resolve(frontendRoot, '..', 'backend', 'artifacts')

function fail(msg) {
  console.error(`[sync-artifact] ${msg}`)
  process.exit(1)
}

function syncOne({ dir, prefix, outName, requiredKeys, optional, describe }) {
  let entries = []
  try {
    entries = readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
  } catch {
    if (optional) return console.log(`[sync-artifact] ${prefix}* not present (skipped)`)
    fail(`backend directory not found: ${dir}`)
  }
  if (entries.length === 0) {
    if (optional) return console.log(`[sync-artifact] no ${prefix}* yet (skipped)`)
    fail(`no ${prefix}*.json found in ${dir}`)
  }
  if (entries.length > 1) {
    fail(`expected exactly one ${prefix}*, found ${entries.length}: ${entries.join(', ')}`)
  }

  const raw = readFileSync(join(dir, entries[0]), 'utf-8')
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    fail(`${entries[0]} is not valid JSON: ${e.message}`)
  }
  for (const key of requiredKeys) {
    if (!(key in parsed)) fail(`${entries[0]} missing required field '${key}'`)
  }

  const outFile = join(frontendRoot, 'src', 'data', outName)
  mkdirSync(dirname(outFile), { recursive: true })
  writeFileSync(outFile, raw, 'utf-8')
  console.log(`[sync-artifact] ${entries[0]} -> src/data/${outName} (${describe(parsed)})`)
}

syncOne({
  dir: join(backendArtifacts, 'snapshots'),
  prefix: 'snapshot-',
  outName: 'snapshot.generated.json',
  requiredKeys: ['schema_version', 'summary', 'stars', 'edges'],
  optional: false,
  describe: (p) => `${p.stars.length} stars, ${p.edges.length} edges, schema ${p.schema_version}`,
})

syncOne({
  dir: join(backendArtifacts, 'series'),
  prefix: 'series-',
  outName: 'series.generated.json',
  requiredKeys: ['schema_version', 'universe', 'frames', 'bookmarks'],
  optional: true,
  describe: (p) =>
    `${p.frames.length} frames, ${p.universe.tickers.length} stars, schema ${p.schema_version}`,
})

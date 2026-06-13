// Copies the canonical Phase 2 snapshot artifact from the backend into a
// gitignored generated file the frontend bundles. The backend artifact
// remains the single source of truth; this copy is a build product.
//
// Run automatically via predev / prebuild / pretest. Fails loudly if the
// backend artifact is missing or ambiguous.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontendRoot = resolve(here, '..')
const snapshotsDir = resolve(frontendRoot, '..', 'backend', 'artifacts', 'snapshots')
const outFile = join(frontendRoot, 'src', 'data', 'snapshot.generated.json')

function fail(msg) {
  console.error(`[sync-artifact] ${msg}`)
  process.exit(1)
}

let entries
try {
  entries = readdirSync(snapshotsDir).filter(
    (f) => f.startsWith('snapshot-') && f.endsWith('.json'),
  )
} catch {
  fail(`backend snapshots directory not found: ${snapshotsDir}`)
}

if (entries.length === 0) fail(`no snapshot-*.json found in ${snapshotsDir}`)
if (entries.length > 1) {
  fail(
    `expected exactly one canonical snapshot, found ${entries.length}: ${entries.join(', ')}. ` +
      `Remove stale artifacts so the source of truth is unambiguous.`,
  )
}

const src = join(snapshotsDir, entries[0])
const raw = readFileSync(src, 'utf-8')

// Sanity-check it parses and carries the fields the frontend depends on.
let parsed
try {
  parsed = JSON.parse(raw)
} catch (e) {
  fail(`canonical artifact is not valid JSON: ${e.message}`)
}
for (const key of ['schema_version', 'summary', 'stars', 'edges']) {
  if (!(key in parsed)) fail(`canonical artifact missing required field '${key}'`)
}

mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, raw, 'utf-8')
console.log(
  `[sync-artifact] ${entries[0]} -> src/data/snapshot.generated.json ` +
    `(${parsed.stars.length} stars, ${parsed.edges.length} edges, schema ${parsed.schema_version})`,
)

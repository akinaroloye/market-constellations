import type { Snapshot } from '../types/snapshot'
import { SUPPORTED_SCHEMA_PREFIX } from '../types/snapshot'
// Generated from the backend canonical artifact by scripts/sync-artifact.mjs.
import generated from '../data/snapshot.generated.json'

// Validates a parsed artifact against the shape the frontend depends on.
// Throws with a precise message — a malformed artifact must never reach
// rendering as silent garbage.

export class SnapshotError extends Error {}

const SECTORS = new Set([
  'technology', 'finance', 'healthcare', 'energy', 'consumer',
  'industrials', 'materials', 'utilities', 'communications', 'real_estate',
])
const CAP_TIERS = new Set(['large', 'mid', 'small'])
const ROLES = new Set(['hub', 'bridge', 'peripheral', 'normal'])

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function validateSnapshot(raw: unknown): Snapshot {
  if (typeof raw !== 'object' || raw === null) {
    throw new SnapshotError('artifact is not an object')
  }
  const obj = raw as Record<string, unknown>

  const schema = obj.schema_version
  if (typeof schema !== 'string') {
    throw new SnapshotError('missing schema_version')
  }
  if (!schema.startsWith(SUPPORTED_SCHEMA_PREFIX)) {
    throw new SnapshotError(
      `unsupported schema_version '${schema}'; expected '${SUPPORTED_SCHEMA_PREFIX}x'. ` +
        `Rebuild the artifact or update the frontend.`,
    )
  }

  const summary = obj.summary as Record<string, unknown> | undefined
  if (!summary) throw new SnapshotError('missing summary')
  for (const field of [
    'n_stars', 'mean_pairwise_correlation', 'shrinkage_alpha',
    'embedding_stress_1', 'n_edges',
  ]) {
    if (!isFiniteNumber(summary[field])) {
      throw new SnapshotError(`summary.${field} is missing or not a finite number`)
    }
  }

  if (!Array.isArray(obj.stars) || obj.stars.length === 0) {
    throw new SnapshotError('stars must be a non-empty array')
  }
  const tickers = new Set<string>()
  for (const star of obj.stars as Record<string, unknown>[]) {
    if (typeof star.ticker !== 'string') throw new SnapshotError('star.ticker must be a string')
    if (tickers.has(star.ticker)) throw new SnapshotError(`duplicate ticker ${star.ticker}`)
    tickers.add(star.ticker)
    if (!SECTORS.has(star.sector as string)) {
      throw new SnapshotError(`star ${star.ticker}: invalid sector '${star.sector}'`)
    }
    if (!CAP_TIERS.has(star.cap_tier as string)) {
      throw new SnapshotError(`star ${star.ticker}: invalid cap_tier '${star.cap_tier}'`)
    }
    const pos = star.position as Record<string, unknown> | undefined
    if (!pos || !isFiniteNumber(pos.x) || !isFiniteNumber(pos.y) || !isFiniteNumber(pos.z)) {
      throw new SnapshotError(`star ${star.ticker}: position must have finite x, y, z`)
    }
    if (!isFiniteNumber(star.degree)) {
      throw new SnapshotError(`star ${star.ticker}: degree must be a finite number`)
    }
    if (!ROLES.has(star.role as string)) {
      throw new SnapshotError(`star ${star.ticker}: invalid role '${star.role}'`)
    }
  }

  if (!Array.isArray(obj.edges)) {
    throw new SnapshotError('edges must be an array')
  }
  for (const edge of obj.edges as Record<string, unknown>[]) {
    if (!tickers.has(edge.a as string) || !tickers.has(edge.b as string)) {
      throw new SnapshotError(
        `edge references unknown ticker(s): ${edge.a}-${edge.b}`,
      )
    }
    if (!isFiniteNumber(edge.weight)) {
      throw new SnapshotError(`edge ${edge.a}-${edge.b}: weight must be a finite number`)
    }
  }

  return raw as Snapshot
}

// The single runtime entry point: the bundled canonical artifact, validated.
export function loadCanonicalSnapshot(): Snapshot {
  return validateSnapshot(generated)
}

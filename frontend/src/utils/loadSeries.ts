import type { Series } from '../types/series'
import { SUPPORTED_SERIES_SCHEMA_PREFIX } from '../types/series'
// Generated from the backend canonical series by scripts/sync-artifact.mjs.
import generated from '../data/series.generated.json'

// Validates a parsed series artifact against the shape the frontend
// depends on. Throws with a precise message — the frontend renders the
// series verbatim and must never ingest malformed structure silently.

export class SeriesError extends Error {}

const SECTORS = new Set([
  'technology', 'finance', 'healthcare', 'energy', 'consumer',
  'industrials', 'materials', 'utilities', 'communications', 'real_estate',
])
const ROLES = new Set(['hub', 'bridge', 'peripheral', 'normal'])

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function validateSeries(raw: unknown): Series {
  if (typeof raw !== 'object' || raw === null) {
    throw new SeriesError('series is not an object')
  }
  const obj = raw as Record<string, unknown>

  const schema = obj.schema_version
  if (typeof schema !== 'string' || !schema.startsWith(SUPPORTED_SERIES_SCHEMA_PREFIX)) {
    throw new SeriesError(
      `unsupported schema_version '${String(schema)}'; expected '${SUPPORTED_SERIES_SCHEMA_PREFIX}x'`,
    )
  }

  const uni = obj.universe as Record<string, unknown> | undefined
  if (!uni) throw new SeriesError('missing universe')
  const { tickers, names, sectors, cap_tiers } = uni as Record<string, unknown[]>
  if (!Array.isArray(tickers) || tickers.length === 0) {
    throw new SeriesError('universe.tickers must be a non-empty array')
  }
  const n = tickers.length
  for (const [key, arr] of [
    ['names', names], ['sectors', sectors], ['cap_tiers', cap_tiers],
  ] as const) {
    if (!Array.isArray(arr) || arr.length !== n) {
      throw new SeriesError(`universe.${key} must have length ${n}`)
    }
  }
  for (const s of sectors) {
    if (!SECTORS.has(s as string)) throw new SeriesError(`invalid sector '${s}'`)
  }

  if (!Array.isArray(obj.frames) || obj.frames.length === 0) {
    throw new SeriesError('frames must be a non-empty array')
  }
  for (const frame of obj.frames as Record<string, unknown>[]) {
    if (typeof frame.window_end !== 'string') {
      throw new SeriesError('frame.window_end must be a string')
    }
    const positions = frame.positions as unknown[]
    if (!Array.isArray(positions) || positions.length !== n) {
      throw new SeriesError(`frame ${frame.window_end}: positions must have length ${n}`)
    }
    for (const p of positions as number[][]) {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(isFiniteNumber)) {
        throw new SeriesError(`frame ${frame.window_end}: each position needs finite x,y,z`)
      }
    }
    const roles = frame.role as unknown[]
    if (!Array.isArray(roles) || roles.length !== n || !roles.every((r) => ROLES.has(r as string))) {
      throw new SeriesError(`frame ${frame.window_end}: role must be ${n} valid roles`)
    }
    if (!Array.isArray(frame.degree) || (frame.degree as unknown[]).length !== n) {
      throw new SeriesError(`frame ${frame.window_end}: degree must have length ${n}`)
    }
    for (const edge of frame.edges as unknown[]) {
      const e = edge as number[]
      if (!Array.isArray(e) || e.length !== 3 || e[0] < 0 || e[0] >= n || e[1] < 0 || e[1] >= n) {
        throw new SeriesError(`frame ${frame.window_end}: edge out of range`)
      }
    }
    const summary = frame.summary as Record<string, unknown> | undefined
    if (!summary || !isFiniteNumber(summary.mean_pairwise_correlation)) {
      throw new SeriesError(`frame ${frame.window_end}: summary incomplete`)
    }
  }

  if (!Array.isArray(obj.bookmarks)) {
    throw new SeriesError('bookmarks must be an array')
  }

  return raw as Series
}

// The single runtime entry point: the bundled canonical series, validated.
export function loadCanonicalSeries(): Series {
  return validateSeries(generated)
}

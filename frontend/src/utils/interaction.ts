import type { SeriesFrame } from '../types/series'

// Pure interaction helpers. Kept out of the R3F/DOM components so the
// exploration behaviour is unit-testable.

export interface Point2D { x: number; y: number }

// A pointer gesture is a CLICK only if it barely moved between down and up;
// anything more is a DRAG (orbit) and must never change selection.
export const CLICK_MOVEMENT_THRESHOLD_PX = 6
export function classifyPointerIntent(
  down: Point2D,
  up: Point2D,
  thresholdPx: number = CLICK_MOVEMENT_THRESHOLD_PX,
): 'click' | 'drag' {
  return Math.hypot(up.x - down.x, up.y - down.y) <= thresholdPx ? 'click' : 'drag'
}

export interface Neighbour {
  index: number
  ticker: string
  name: string
  rho: number // implied correlation from the edge weight
}

// The 1-hop MST neighbourhood of a star at `index` in a given frame,
// sorted by correlation strength (strongest first). ρ = 1 − d²/2 is an
// algebraic relabel of the stored Mantegna distance — no new statistic.
export function neighboursOf(
  frame: SeriesFrame,
  index: number,
  tickers: string[],
  names: string[],
): Neighbour[] {
  const out: Neighbour[] = []
  for (const [i, j, w] of frame.edges) {
    const other = i === index ? j : j === index ? i : -1
    if (other === -1) continue
    out.push({ index: other, ticker: tickers[other], name: names[other], rho: 1 - (w * w) / 2 })
  }
  out.sort((a, b) => b.rho - a.rho)
  return out
}

// Adaptive playback: spend more time where the market changes most. The
// per-frame displacement (the artifact's alignment_error) modulates speed —
// turbulent frames slow down, calm frames run near base. Uses only data
// already in the artifact; invents nothing.
export function adaptiveSpeed(
  baseFps: number,
  displacement: number,
  reference: number,
  minMult: number = 0.25,
  maxMult: number = 1.4,
): number {
  const d = Math.max(displacement, 1e-6)
  const mult = Math.min(maxMult, Math.max(minMult, reference / d))
  return baseFps * mult
}

// Camera distance that frames a sphere of the given radius at a vertical
// FOV, with padding. Clamped so extreme neighbourhoods stay sensible.
export function framingDistance(
  radius: number,
  fovDeg: number,
  padding: number = 1.6,
  minDistance: number = 45,
  maxDistance: number = 150,
): number {
  const halfFov = (fovDeg * Math.PI) / 180 / 2
  const d = (radius * padding) / Math.tan(halfFov)
  return Math.min(maxDistance, Math.max(minDistance, d))
}

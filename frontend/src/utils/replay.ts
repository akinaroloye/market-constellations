import type { SeriesFrame, SeriesFrameSummary, Bookmark } from '../types/series'

// Pure replay math. The R3F driver calls these each frame; keeping them
// pure (no Three, no React) makes the temporal engine fully testable while
// the WebGL layer stays a thin renderer.

export interface FrameBracket {
  i: number // floor frame index
  j: number // ceil frame index (== i at the end)
  t: number // interpolation fraction in [0,1]
}

// Maps a continuous playhead ∈ [0, nFrames-1] to the two bracketing frames
// and the fraction between them. Clamps out-of-range playheads.
export function frameBracket(playhead: number, nFrames: number): FrameBracket {
  if (nFrames <= 0) throw new Error('nFrames must be positive')
  const max = nFrames - 1
  const clamped = Math.min(max, Math.max(0, playhead))
  const i = Math.floor(clamped)
  const j = Math.min(i + 1, max)
  return { i, j, t: clamped - i }
}

// Nearest frame index — for categorical values (role) and integer degree
// that must not be interpolated.
export function nearestFrameIndex(playhead: number, nFrames: number): number {
  const max = nFrames - 1
  return Math.min(max, Math.max(0, Math.round(playhead)))
}

// Advance the playhead by `speed` frames/second over `dt` seconds. Loops
// back to 0 past the end when `loop`, else clamps.
export function advancePlayhead(
  playhead: number,
  speed: number,
  dt: number,
  nFrames: number,
  loop: boolean,
): number {
  const max = nFrames - 1
  let next = playhead + speed * dt
  if (next >= max) {
    next = loop ? next % max : max
  } else if (next < 0) {
    next = 0
  }
  return next
}

// Writes interpolated positions into a preallocated flat buffer (3 floats
// per star), reused every frame — no per-frame allocation.
export function writeInterpolatedPositions(
  out: Float32Array,
  a: number[][],
  b: number[][],
  t: number,
): void {
  for (let k = 0; k < a.length; k++) {
    const ax = a[k][0], ay = a[k][1], az = a[k][2]
    const o = k * 3
    out[o] = ax + (b[k][0] - ax) * t
    out[o + 1] = ay + (b[k][1] - ay) * t
    out[o + 2] = az + (b[k][2] - az) * t
  }
}

export interface UnionEdge {
  i: number
  j: number
  inA: boolean
  inB: boolean
}

// Union of two frames' edge sets, tagged with presence in each. Lets the
// renderer fade an edge out (inA && !inB) or in (!inA && inB) while an
// edge present in both stays solid.
export function unionEdges(a: SeriesFrame, b: SeriesFrame): UnionEdge[] {
  const key = (i: number, j: number) => `${Math.min(i, j)}-${Math.max(i, j)}`
  const map = new Map<string, UnionEdge>()
  for (const [i, j] of a.edges) {
    map.set(key(i, j), { i, j, inA: true, inB: false })
  }
  for (const [i, j] of b.edges) {
    const k = key(i, j)
    const existing = map.get(k)
    if (existing) existing.inB = true
    else map.set(k, { i, j, inA: false, inB: true })
  }
  return [...map.values()]
}

// Per-edge alpha multiplier during a transition: present→present stays 1,
// appearing fades 0→1, disappearing fades 1→0.
export function edgeAlpha(inA: boolean, inB: boolean, t: number): number {
  const a = inA ? 1 : 0
  const b = inB ? 1 : 0
  return a + (b - a) * t
}

// Interpolated market metrics for the live readout.
export function interpolateSummary(
  a: SeriesFrameSummary,
  b: SeriesFrameSummary,
  t: number,
): { meanCorrelation: number; shrinkageAlpha: number; stress: number; nEdges: number } {
  const lerp = (x: number, y: number) => x + (y - x) * t
  return {
    meanCorrelation: lerp(a.mean_pairwise_correlation, b.mean_pairwise_correlation),
    shrinkageAlpha: lerp(a.shrinkage_alpha, b.shrinkage_alpha),
    stress: lerp(a.embedding_stress_1, b.embedding_stress_1),
    nEdges: Math.round(lerp(a.n_edges, b.n_edges)),
  }
}

// Frame index whose window_end is closest to a bookmark's date. Bookmarks
// jump the replay here instantly.
export function bookmarkFrameIndex(bookmark: Bookmark, frames: SeriesFrame[]): number {
  const target = Date.parse(bookmark.date)
  let best = 0
  let bestGap = Infinity
  frames.forEach((frame, idx) => {
    const gap = Math.abs(Date.parse(frame.window_end) - target)
    if (gap < bestGap) {
      bestGap = gap
      best = idx
    }
  })
  return best
}

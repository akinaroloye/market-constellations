import {
  classifyPointerIntent,
  neighboursOf,
  adaptiveSpeed,
  framingDistance,
  CLICK_MOVEMENT_THRESHOLD_PX,
} from './interaction'
import type { SeriesFrame } from '../types/series'

describe('classifyPointerIntent', () => {
  it('treats a still pointer as a click', () => {
    expect(classifyPointerIntent({ x: 100, y: 100 }, { x: 102, y: 101 })).toBe('click')
  })
  it('treats a moved pointer as a drag', () => {
    expect(classifyPointerIntent({ x: 100, y: 100 }, { x: 140, y: 100 })).toBe('drag')
  })
  it('is a click exactly at the threshold, a drag just beyond', () => {
    const t = CLICK_MOVEMENT_THRESHOLD_PX
    expect(classifyPointerIntent({ x: 0, y: 0 }, { x: t, y: 0 })).toBe('click')
    expect(classifyPointerIntent({ x: 0, y: 0 }, { x: t + 1, y: 0 })).toBe('drag')
  })
})

const frame = (edges: [number, number, number][]): SeriesFrame => ({
  window_end: '2020-03-20',
  positions: [], degree: [], role: [],
  edges,
  summary: {
    n_observations: 90, mean_pairwise_correlation: 0.1, median_pairwise_correlation: 0.1,
    shrinkage_alpha: 0.2, embedding_stress_1: 0.27, n_edges: edges.length, alignment_error: 0.1,
  },
})

describe('neighboursOf', () => {
  const tickers = ['AAA', 'BBB', 'CCC', 'DDD']
  const names = ['Alpha', 'Beta', 'Gamma', 'Delta']
  // distances: 0-1 tight (ρ high), 0-2 looser, 1-3 unrelated to node 0
  const f = frame([[0, 1, 0.6], [0, 2, 1.0], [1, 3, 0.7]])

  it('returns only 1-hop neighbours of the node, strongest ρ first', () => {
    const n = neighboursOf(f, 0, tickers, names)
    expect(n.map((x) => x.ticker)).toEqual(['BBB', 'CCC']) // not DDD (2 hops)
    expect(n[0].rho).toBeGreaterThan(n[1].rho)
  })
  it('computes ρ = 1 − d²/2 from the edge weight', () => {
    const n = neighboursOf(f, 0, tickers, names)
    const bbb = n.find((x) => x.ticker === 'BBB')!
    expect(bbb.rho).toBeCloseTo(1 - 0.6 * 0.6 / 2)
  })
  it('returns empty for an isolated index', () => {
    expect(neighboursOf(frame([[1, 2, 0.5]]), 0, tickers, names)).toEqual([])
  })
})

describe('adaptiveSpeed', () => {
  it('runs near base when displacement equals the reference', () => {
    expect(adaptiveSpeed(6, 0.1, 0.1)).toBeCloseTo(6)
  })
  it('slows down when displacement is large (turbulent frame)', () => {
    expect(adaptiveSpeed(6, 0.6, 0.1)).toBeLessThan(6)
  })
  it('speeds up (capped) when displacement is small (calm frame)', () => {
    const s = adaptiveSpeed(6, 0.001, 0.1)
    expect(s).toBeGreaterThan(6)
    expect(s).toBeLessThanOrEqual(6 * 1.4)
  })
  it('clamps the slow end', () => {
    expect(adaptiveSpeed(6, 100, 0.1)).toBe(6 * 0.25)
  })
  it('is monotonic: more change ⇒ never faster', () => {
    const a = adaptiveSpeed(6, 0.2, 0.1)
    const b = adaptiveSpeed(6, 0.4, 0.1)
    expect(b).toBeLessThanOrEqual(a)
  })
})

describe('framingDistance', () => {
  it('grows with neighbourhood radius', () => {
    expect(framingDistance(30, 65)).toBeGreaterThan(framingDistance(10, 65))
  })
  it('clamps to sane bounds', () => {
    expect(framingDistance(0, 65)).toBeGreaterThanOrEqual(45)
    expect(framingDistance(10000, 65)).toBeLessThanOrEqual(150)
  })
})

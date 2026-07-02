import {
  frameBracket,
  nearestFrameIndex,
  advancePlayhead,
  writeInterpolatedPositions,
  unionEdges,
  edgeAlpha,
  interpolateSummary,
  bookmarkFrameIndex,
} from './replay'
import type { SeriesFrame, SeriesFrameSummary, Bookmark } from '../types/series'

const summary = (over: Partial<SeriesFrameSummary> = {}): SeriesFrameSummary => ({
  n_observations: 90, mean_pairwise_correlation: 0.1, median_pairwise_correlation: 0.1,
  shrinkage_alpha: 0.2, embedding_stress_1: 0.27, n_edges: 2, alignment_error: 0, ...over,
})

const frame = (date: string, edges: [number, number, number][]): SeriesFrame => ({
  window_end: date,
  positions: [[0, 0, 0], [1, 1, 1], [2, 2, 2]],
  degree: [1, 1, 1], role: ['normal', 'normal', 'normal'],
  edges, summary: summary({ n_edges: edges.length }),
})

describe('frameBracket', () => {
  it('brackets an interior playhead', () => {
    expect(frameBracket(2.25, 10)).toEqual({ i: 2, j: 3, t: 0.25 })
  })
  it('returns t=0 at an exact integer', () => {
    expect(frameBracket(4, 10)).toEqual({ i: 4, j: 5, t: 0 })
  })
  it('clamps at the end with no overshoot', () => {
    expect(frameBracket(9, 10)).toEqual({ i: 9, j: 9, t: 0 })
    expect(frameBracket(12, 10)).toEqual({ i: 9, j: 9, t: 0 })
  })
  it('clamps below zero', () => {
    expect(frameBracket(-3, 10)).toEqual({ i: 0, j: 1, t: 0 })
  })
})

describe('nearestFrameIndex', () => {
  it('rounds to the nearest frame and clamps', () => {
    expect(nearestFrameIndex(2.4, 10)).toBe(2)
    expect(nearestFrameIndex(2.6, 10)).toBe(3)
    expect(nearestFrameIndex(99, 10)).toBe(9)
  })
})

describe('advancePlayhead', () => {
  it('advances by speed*dt', () => {
    expect(advancePlayhead(0, 2, 0.5, 100, false)).toBeCloseTo(1)
  })
  it('clamps at the end when not looping', () => {
    expect(advancePlayhead(98, 10, 1, 100, false)).toBe(99)
  })
  it('loops past the end when looping', () => {
    expect(advancePlayhead(98, 5, 1, 100, true)).toBeLessThan(99)
  })
})

describe('writeInterpolatedPositions', () => {
  it('lerps into a preallocated buffer', () => {
    const a = [[0, 0, 0], [10, 20, 30]]
    const b = [[10, 10, 10], [20, 40, 60]]
    const out = new Float32Array(6)
    writeInterpolatedPositions(out, a, b, 0.5)
    expect([...out]).toEqual([5, 5, 5, 15, 30, 45])
  })
  it('returns endpoints exactly at t=0 and t=1', () => {
    const a = [[1, 2, 3]], b = [[4, 5, 6]]
    const out = new Float32Array(3)
    writeInterpolatedPositions(out, a, b, 0)
    expect([...out]).toEqual([1, 2, 3])
    writeInterpolatedPositions(out, a, b, 1)
    expect([...out]).toEqual([4, 5, 6])
  })
})

describe('unionEdges', () => {
  it('tags presence in each frame', () => {
    const a = frame('2020-01-03', [[0, 1, 0.5], [1, 2, 0.6]])
    const b = frame('2020-01-10', [[1, 2, 0.6], [0, 2, 0.7]])
    const union = unionEdges(a, b)
    const find = (i: number, j: number) =>
      union.find((e) => (e.i === i && e.j === j) || (e.i === j && e.j === i))!
    expect(find(0, 1)).toMatchObject({ inA: true, inB: false }) // disappears
    expect(find(1, 2)).toMatchObject({ inA: true, inB: true })  // persists
    expect(find(0, 2)).toMatchObject({ inA: false, inB: true }) // appears
    expect(union).toHaveLength(3)
  })
  it('treats edges as undirected', () => {
    const a = frame('d1', [[0, 1, 0.5]])
    const b = frame('d2', [[1, 0, 0.5]])
    expect(unionEdges(a, b)).toHaveLength(1)
  })
})

describe('edgeAlpha', () => {
  it('holds solid when present in both', () => {
    expect(edgeAlpha(true, true, 0.5)).toBe(1)
  })
  it('fades in when appearing', () => {
    expect(edgeAlpha(false, true, 0.25)).toBe(0.25)
  })
  it('fades out when disappearing', () => {
    expect(edgeAlpha(true, false, 0.25)).toBe(0.75)
  })
})

describe('interpolateSummary', () => {
  it('interpolates metrics and rounds edge count', () => {
    const a = summary({ mean_pairwise_correlation: 0.1, shrinkage_alpha: 0.2, embedding_stress_1: 0.26, n_edges: 100 })
    const b = summary({ mean_pairwise_correlation: 0.5, shrinkage_alpha: 0.4, embedding_stress_1: 0.30, n_edges: 103 })
    const m = interpolateSummary(a, b, 0.5)
    expect(m.meanCorrelation).toBeCloseTo(0.3)
    expect(m.shrinkageAlpha).toBeCloseTo(0.3)
    expect(m.stress).toBeCloseTo(0.28)
    expect(m.nEdges).toBe(102) // round(101.5)
  })
})

describe('bookmarkFrameIndex', () => {
  const frames = [frame('2020-02-21', []), frame('2020-03-20', []), frame('2020-04-17', [])]
  it('finds the frame closest to the bookmark date', () => {
    const bm: Bookmark = { id: 'covid', label: 'COVID', date: '2020-03-18', description: '' }
    expect(bookmarkFrameIndex(bm, frames)).toBe(1)
  })
  it('snaps to the first frame for an early date', () => {
    const bm: Bookmark = { id: 'x', label: 'x', date: '2019-01-01', description: '' }
    expect(bookmarkFrameIndex(bm, frames)).toBe(0)
  })
})

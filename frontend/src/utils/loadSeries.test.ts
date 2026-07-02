import { validateSeries, SeriesError } from './loadSeries'

function validRaw() {
  return {
    schema_version: '2c.1',
    pipeline_version: '0.1.0',
    content_hash: 'abc',
    config: { range_start: '2019-01-01', range_end: '2026-06-12', cadence: 'weekly', window_days: 90 },
    universe: {
      tickers: ['AAA', 'BBB', 'CCC'],
      names: ['Alpha', 'Beta', 'Gamma'],
      sectors: ['technology', 'finance', 'energy'],
      cap_tiers: ['large', 'mid', 'small'],
    },
    frames: [
      {
        window_end: '2019-02-01',
        positions: [[0, 0, 0], [1, 1, 1], [2, 2, 2]],
        degree: [1, 2, 1], role: ['peripheral', 'hub', 'peripheral'],
        edges: [[0, 1, 0.5], [1, 2, 0.6]],
        summary: { n_observations: 90, mean_pairwise_correlation: 0.1,
                   median_pairwise_correlation: 0.1, shrinkage_alpha: 0.2,
                   embedding_stress_1: 0.27, n_edges: 2, alignment_error: 0 },
      },
    ],
    bookmarks: [{ id: 'covid-2020', label: 'COVID Crash', date: '2020-03-20', description: '' }],
  }
}

describe('validateSeries', () => {
  it('accepts a well-formed series', () => {
    const s = validateSeries(validRaw())
    expect(s.universe.tickers).toHaveLength(3)
    expect(s.frames).toHaveLength(1)
    expect(s.bookmarks[0].id).toBe('covid-2020')
  })

  it('rejects a non-object', () => {
    expect(() => validateSeries(null)).toThrow(SeriesError)
  })

  it('rejects an unsupported schema version', () => {
    expect(() => validateSeries({ ...validRaw(), schema_version: '2b.2' })).toThrow(/unsupported/)
  })

  it('rejects mismatched universe array lengths', () => {
    const raw = validRaw()
    raw.universe.names = ['Alpha', 'Beta'] // one short
    expect(() => validateSeries(raw)).toThrow(/names must have length 3/)
  })

  it('rejects an invalid sector', () => {
    const raw = validRaw()
    raw.universe.sectors[0] = 'crypto'
    expect(() => validateSeries(raw)).toThrow(/invalid sector/)
  })

  it('rejects a frame whose positions length != universe size', () => {
    const raw = validRaw()
    raw.frames[0].positions = [[0, 0, 0]]
    expect(() => validateSeries(raw)).toThrow(/positions must have length 3/)
  })

  it('rejects an edge index out of range', () => {
    const raw = validRaw()
    raw.frames[0].edges = [[0, 9, 0.5]]
    expect(() => validateSeries(raw)).toThrow(/edge out of range/)
  })

  it('rejects an empty frames array', () => {
    expect(() => validateSeries({ ...validRaw(), frames: [] })).toThrow(/non-empty/)
  })

  it('rejects a bad role', () => {
    const raw = validRaw()
    raw.frames[0].role[0] = 'megahub'
    expect(() => validateSeries(raw)).toThrow(/valid roles/)
  })
})

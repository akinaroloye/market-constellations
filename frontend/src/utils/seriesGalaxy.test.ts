import { buildSeriesGalaxy } from './seriesGalaxy'
import { loadCanonicalSeries } from './loadSeries'
import { SECTOR_COLORS, MARKET_CAP_RADII } from '../types/market'
import type { Series } from '../types/series'

const series = loadCanonicalSeries()

describe('buildSeriesGalaxy', () => {
  const { stars, designedFlat } = buildSeriesGalaxy(series)

  it('produces one render-star per universe ticker, indexed in order', () => {
    expect(stars).toHaveLength(series.universe.tickers.length)
    stars.forEach((s, i) => {
      expect(s.index).toBe(i)
      expect(s.ticker).toBe(series.universe.tickers[i])
    })
  })

  it('assigns sector colour and cap-tier radius', () => {
    for (const s of stars) {
      expect(s.color).toBe(SECTOR_COLORS[s.sector])
      expect(s.radius).toBe(MARKET_CAP_RADII[s.marketCapTier])
    }
  })

  it('fills a designed-position buffer of nStars×3 finite values', () => {
    expect(designedFlat).toHaveLength(stars.length * 3)
    expect(designedFlat.every((v) => Number.isFinite(v))).toBe(true)
  })

  it('is deterministic', () => {
    const again = buildSeriesGalaxy(series)
    expect([...again.designedFlat]).toEqual([...designedFlat])
  })

  it('every phaseOffset is in [0, 2π)', () => {
    for (const s of stars) {
      expect(s.phaseOffset).toBeGreaterThanOrEqual(0)
      expect(s.phaseOffset).toBeLessThan(Math.PI * 2)
    }
  })
})

describe('canonical series shape', () => {
  const s: Series = series
  it('is a spanning tree per frame (N-1 edges) and constant membership', () => {
    const n = s.universe.tickers.length
    for (const frame of s.frames) {
      expect(frame.positions).toHaveLength(n)
      expect(frame.edges.length).toBe(n - 1)
    }
  })
  it('carries the COVID bookmark', () => {
    expect(s.bookmarks.some((b) => b.id === 'covid-2020')).toBe(true)
  })
})

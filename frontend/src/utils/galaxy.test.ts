import { buildGalaxyStars, buildGalaxyEdges, edgeTouches } from './galaxy'
import { loadCanonicalSnapshot } from './loadSnapshot'
import { SECTOR_COLORS, MARKET_CAP_RADII } from '../types/market'
import type { Snapshot } from '../types/snapshot'

const snapshot = loadCanonicalSnapshot()

describe('buildGalaxyStars', () => {
  const stars = buildGalaxyStars(snapshot)

  it('produces one star per artifact star', () => {
    expect(stars).toHaveLength(snapshot.stars.length)
  })

  it('carries both designed and measured positions', () => {
    for (const star of stars) {
      for (const p of [star.designed, star.measured]) {
        expect(Number.isFinite(p.x)).toBe(true)
        expect(Number.isFinite(p.y)).toBe(true)
        expect(Number.isFinite(p.z)).toBe(true)
      }
    }
  })

  it('takes measured positions verbatim from the artifact (no recomputation)', () => {
    stars.forEach((star, i) => {
      expect(star.measured.x).toBe(snapshot.stars[i].position.x)
      expect(star.measured.y).toBe(snapshot.stars[i].position.y)
      expect(star.measured.z).toBe(snapshot.stars[i].position.z)
    })
  })

  it('assigns the correct sector colour and cap-tier radius', () => {
    for (const star of stars) {
      expect(star.color).toBe(SECTOR_COLORS[star.sector])
      expect(star.radius).toBe(MARKET_CAP_RADII[star.marketCapTier])
    }
  })

  it('designed positions are deterministic across builds', () => {
    const again = buildGalaxyStars(snapshot)
    expect(again.map((s) => s.designed)).toEqual(stars.map((s) => s.designed))
  })

  it('every phaseOffset is in [0, 2π)', () => {
    for (const star of stars) {
      expect(star.phaseOffset).toBeGreaterThanOrEqual(0)
      expect(star.phaseOffset).toBeLessThan(Math.PI * 2)
    }
  })
})

describe('buildGalaxyEdges', () => {
  const stars = buildGalaxyStars(snapshot)
  const edges = buildGalaxyEdges(snapshot, stars)

  it('resolves every artifact edge to valid star indices', () => {
    expect(edges).toHaveLength(snapshot.edges.length)
    for (const edge of edges) {
      expect(stars[edge.aIndex].ticker).toBe(edge.aTicker)
      expect(stars[edge.bIndex].ticker).toBe(edge.bTicker)
    }
  })

  it('forms a spanning tree (N-1 edges over N stars)', () => {
    expect(edges.length).toBe(stars.length - 1)
  })

  it('throws if an edge references an unknown ticker', () => {
    const broken: Snapshot = {
      ...snapshot,
      edges: [{ a: 'AAA', b: 'ZZZ', weight: 1 }],
    }
    expect(() => buildGalaxyEdges(broken, stars)).toThrow(/unknown ticker/)
  })
})

describe('edgeTouches', () => {
  it('identifies edges incident to a ticker', () => {
    const edge = { aTicker: 'AAPL', bTicker: 'MSFT', aIndex: 0, bIndex: 1, weight: 0.5 }
    expect(edgeTouches(edge, 'AAPL')).toBe(true)
    expect(edgeTouches(edge, 'MSFT')).toBe(true)
    expect(edgeTouches(edge, 'NVDA')).toBe(false)
  })
})

import { STOCKS } from '../data/stocks'
import { SECTOR_COLORS, MARKET_CAP_RADII } from '../types/market'
import type { Sector } from '../types/market'
import {
  getSectorCenter,
  computeStarPosition,
  computePhaseOffset,
  buildGalaxy,
  SCATTER_XZ,
  SCATTER_Y,
} from './positioning'

const ALL_SECTORS: Sector[] = [
  'technology', 'finance', 'healthcare', 'energy', 'consumer',
  'industrials', 'materials', 'utilities', 'communications', 'real_estate',
]

// ─── getSectorCenter ──────────────────────────────────────────────────────────

describe('getSectorCenter', () => {
  it('returns finite, non-NaN coordinates for every sector', () => {
    for (const sector of ALL_SECTORS) {
      const { x, y, z } = getSectorCenter(sector)
      expect(isFinite(x)).toBe(true)
      expect(isFinite(y)).toBe(true)
      expect(isFinite(z)).toBe(true)
    }
  })

  it('sector centers all lie on the galactic plane (y === 0)', () => {
    for (const sector of ALL_SECTORS) {
      expect(getSectorCenter(sector).y).toBe(0)
    }
  })

  it('technology and finance face exactly opposite directions from the origin', () => {
    const tech = getSectorCenter('technology')
    const fin  = getSectorCenter('finance')
    const magT = Math.hypot(tech.x, tech.z)
    const magF = Math.hypot(fin.x,  fin.z)
    const dot  = (tech.x * fin.x + tech.z * fin.z) / (magT * magF)
    // Dot product of unit vectors ≈ -1 means they point in opposite directions
    expect(dot).toBeCloseTo(-1, 5)
  })

  it('healthcare and energy face exactly opposite directions from the origin', () => {
    const h   = getSectorCenter('healthcare')
    const e   = getSectorCenter('energy')
    const magH = Math.hypot(h.x, h.z)
    const magE = Math.hypot(e.x, e.z)
    const dot  = (h.x * e.x + h.z * e.z) / (magH * magE)
    expect(dot).toBeCloseTo(-1, 5)
  })

  it('outer sectors are farther from the galactic core than inner sectors', () => {
    const radius = (s: Sector) => {
      const { x, z } = getSectorCenter(s)
      return Math.hypot(x, z)
    }
    // Radial bands increase with theta: tech/finance (inner) → ... →
    // communications/real_estate (outermost tips).
    expect(radius('healthcare')).toBeGreaterThan(radius('technology'))
    expect(radius('consumer')).toBeGreaterThan(radius('healthcare'))
    expect(radius('materials')).toBeGreaterThan(radius('consumer'))
    expect(radius('communications')).toBeGreaterThan(radius('materials'))
    // Paired sectors share a band (equal radius).
    expect(radius('finance')).toBeCloseTo(radius('technology'), 5)
    expect(radius('real_estate')).toBeCloseTo(radius('communications'), 5)
  })

  it('all ten sector centers are well-separated from each other (> 10 units)', () => {
    const centers = ALL_SECTORS.map(getSectorCenter)
    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        const dist = Math.hypot(
          centers[i].x - centers[j].x,
          centers[i].z - centers[j].z,
        )
        expect(dist).toBeGreaterThan(10)
      }
    }
  })

  it('sector centers fall within the expected radial range of the spiral', () => {
    // Spiral runs from ~15 units (inner) to ~58 units (outer tips) with SPIRAL_A=10
    for (const sector of ALL_SECTORS) {
      const { x, z } = getSectorCenter(sector)
      const r = Math.hypot(x, z)
      expect(r).toBeGreaterThan(10)
      expect(r).toBeLessThan(100)
    }
  })
})

// ─── computePhaseOffset ──────────────────────────────────────────────────────

describe('computePhaseOffset', () => {
  it('returns values in [0, 2π) for all stock indices', () => {
    for (let i = 0; i < 50; i++) {
      const phase = computePhaseOffset(i)
      expect(phase).toBeGreaterThanOrEqual(0)
      expect(phase).toBeLessThan(Math.PI * 2)
    }
  })

  it('is deterministic for the same index', () => {
    expect(computePhaseOffset(0)).toBe(computePhaseOffset(0))
    expect(computePhaseOffset(17)).toBe(computePhaseOffset(17))
  })

  it('produces distinct values for consecutive indices', () => {
    const phases = Array.from({ length: 50 }, (_, i) => computePhaseOffset(i))
    const unique = new Set(phases)
    expect(unique.size).toBe(50)
  })

  it('phase seed is independent from position seed (no correlation)', () => {
    // Phase offset at index 0 must differ from the first position PRNG value
    // at index 0. If they used the same seed they would be identical.
    const phaseAtZero = computePhaseOffset(0)
    const pos = computeStarPosition(0, 'technology')
    // The position is derived from the same index but a different seed stream.
    // It is astronomically unlikely they produce the same floating-point value.
    const posFirstValue = pos.x  // proxy — if seeds were the same these would match
    expect(phaseAtZero).not.toBeCloseTo(posFirstValue, 10)
  })
})

// ─── computeStarPosition ─────────────────────────────────────────────────────

describe('computeStarPosition', () => {
  it('is fully deterministic for the same inputs', () => {
    const p1 = computeStarPosition(7, 'technology')
    const p2 = computeStarPosition(7, 'technology')
    expect(p1).toEqual(p2)
  })

  it('different stock indices produce different positions within the same sector', () => {
    const p0 = computeStarPosition(0, 'finance')
    const p1 = computeStarPosition(1, 'finance')
    expect(p0).not.toEqual(p1)
  })

  it('same index in different sectors produces different positions', () => {
    const pTech = computeStarPosition(0, 'technology')
    const pFin  = computeStarPosition(0, 'finance')
    expect(pTech).not.toEqual(pFin)
  })

  it('produces finite coordinates for all 50 stocks', () => {
    STOCKS.forEach((stock, i) => {
      const { x, y, z } = computeStarPosition(i, stock.sector)
      expect(isFinite(x)).toBe(true)
      expect(isFinite(y)).toBe(true)
      expect(isFinite(z)).toBe(true)
    })
  })

  it('each star lies within 5 scatter radii of its sector center (no stray stars)', () => {
    STOCKS.forEach((stock, i) => {
      const center = getSectorCenter(stock.sector)
      const pos    = computeStarPosition(i, stock.sector)
      const distXZ = Math.hypot(pos.x - center.x, pos.z - center.z)
      const distY  = Math.abs(pos.y)
      expect(distXZ).toBeLessThan(5 * SCATTER_XZ)
      expect(distY).toBeLessThan(5 * SCATTER_Y)
    })
  })
})

// ─── buildGalaxy ─────────────────────────────────────────────────────────────

describe('buildGalaxy', () => {
  // Build once and reuse across tests — positions are deterministic
  const galaxy = buildGalaxy(STOCKS)

  it('returns exactly one StockStar per input stock', () => {
    expect(galaxy).toHaveLength(STOCKS.length)
  })

  it('preserves all identity fields from the source stock', () => {
    STOCKS.forEach((stock, i) => {
      expect(galaxy[i].ticker).toBe(stock.ticker)
      expect(galaxy[i].name).toBe(stock.name)
      expect(galaxy[i].sector).toBe(stock.sector)
      expect(galaxy[i].marketCapTier).toBe(stock.marketCapTier)
    })
  })

  it('assigns the correct sector colour to every star', () => {
    for (const star of galaxy) {
      expect(star.color).toBe(SECTOR_COLORS[star.sector])
    }
  })

  it('assigns the correct market-cap radius to every star', () => {
    for (const star of galaxy) {
      expect(star.radius).toBe(MARKET_CAP_RADII[star.marketCapTier])
    }
  })

  it('is fully deterministic — two calls produce identical galaxies', () => {
    expect(buildGalaxy(STOCKS)).toEqual(galaxy)
  })

  it('stars have non-trivial vertical (y) spread', () => {
    const ys = galaxy.map(s => s.position.y)
    const mean = ys.reduce((a, b) => a + b, 0) / ys.length
    const variance = ys.reduce((s, y) => s + (y - mean) ** 2, 0) / ys.length
    expect(variance).toBeGreaterThan(0)
  })

  it('technology and finance clusters are well-separated in the galactic plane', () => {
    const clusterMean = (sector: Sector) => {
      const stars = galaxy.filter(s => s.sector === sector)
      return {
        x: stars.reduce((s, st) => s + st.position.x, 0) / stars.length,
        z: stars.reduce((s, st) => s + st.position.z, 0) / stars.length,
      }
    }
    const techMean = clusterMean('technology')
    const finMean  = clusterMean('finance')
    const dist = Math.hypot(techMean.x - finMean.x, techMean.z - finMean.z)
    expect(dist).toBeGreaterThan(SCATTER_XZ)
  })

  it('all 50 star positions are finite', () => {
    for (const star of galaxy) {
      expect(isFinite(star.position.x)).toBe(true)
      expect(isFinite(star.position.y)).toBe(true)
      expect(isFinite(star.position.z)).toBe(true)
    }
  })

  it('all 50 star radii are positive numbers', () => {
    for (const star of galaxy) {
      expect(star.radius).toBeGreaterThan(0)
    }
  })

  it('every star has a phaseOffset in [0, 2π)', () => {
    for (const star of galaxy) {
      expect(star.phaseOffset).toBeGreaterThanOrEqual(0)
      expect(star.phaseOffset).toBeLessThan(Math.PI * 2)
    }
  })

  it('phase offsets are not all identical (stars pulse out of sync)', () => {
    const phases = galaxy.map(s => s.phaseOffset)
    const unique = new Set(phases)
    expect(unique.size).toBe(galaxy.length)
  })
})

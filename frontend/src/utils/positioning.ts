import { mulberry32 } from './prng'
import type { RNG } from './prng'
import type { Sector, StarPosition, StockDefinition, StockStar } from '../types/market'
import { SECTOR_COLORS, MARKET_CAP_RADII } from '../types/market'

// σ reduced from 15 → 7: clusters go from near-overlapping (3σ≈45 units)
// to clearly distinct (3σ≈21 units), making arm paths legible.
export const SCATTER_XZ = 7
export const SCATTER_Y  = 2.5

// Logarithmic spiral: r = SPIRAL_A * e^(SPIRAL_B * θ)
// SPIRAL_A reduced from 15 → 10 so the outer consumer arm (θ=2.8π, r≈54)
// fits comfortably within the default camera frustum instead of clipping
// to the screen corners (which happened at the original r≈73).
const SPIRAL_A = 10
const SPIRAL_B = 0.18

// Two arms sit exactly π apart so paired sectors face opposite directions.
const ARM_BASE_ANGLES: [number, number] = [0, Math.PI]

type ArmIndex = 0 | 1

interface ArmPosition {
  arm: ArmIndex
  theta: number
}

// Each sector is fixed at one position along one spiral arm.
// Arm 0 and arm 1 are mirror images, making paired sectors (tech/finance,
// healthcare/energy) sit on opposite sides of the galactic core.
const SECTOR_ARM_POSITIONS: Record<Sector, ArmPosition> = {
  technology: { arm: 0, theta: 0.7 * Math.PI },
  finance:    { arm: 1, theta: 0.7 * Math.PI },  // mirrors technology
  healthcare: { arm: 0, theta: 1.8 * Math.PI },
  energy:     { arm: 1, theta: 1.8 * Math.PI },  // mirrors healthcare
  consumer:   { arm: 0, theta: 2.8 * Math.PI },  // tip of arm 0
}

function spiralPoint(theta: number, arm: ArmIndex): { x: number; z: number } {
  const r = SPIRAL_A * Math.exp(SPIRAL_B * theta)
  const angle = theta + ARM_BASE_ANGLES[arm]
  return {
    x: r * Math.cos(angle),
    z: r * Math.sin(angle),
  }
}

// Box-Muller transform — converts two uniform [0,1) values into two
// independent standard-normal samples.
function gaussianPair(rng: RNG): [number, number] {
  const u1 = Math.max(rng(), Number.EPSILON)  // guard log(0)
  const u2 = rng()
  const mag = Math.sqrt(-2 * Math.log(u1))
  const angle = 2 * Math.PI * u2
  return [mag * Math.cos(angle), mag * Math.sin(angle)]
}

// Spread stock indices across the full 32-bit seed space using a large prime.
function stockSeed(index: number): number {
  return (index * 2654435761) >>> 0
}

// Separate seed stream for phase so position scatter and animation phase
// are statistically independent.
function phaseSeed(index: number): number {
  return (index * 1664525 + 1013904223) >>> 0
}

export function getSectorCenter(sector: Sector): StarPosition {
  const { arm, theta } = SECTOR_ARM_POSITIONS[sector]
  const { x, z } = spiralPoint(theta, arm)
  return { x, y: 0, z }
}

export function computeStarPosition(stockIndex: number, sector: Sector): StarPosition {
  const center = getSectorCenter(sector)
  const rng = mulberry32(stockSeed(stockIndex))
  const [dx, dy] = gaussianPair(rng)
  const [dz]     = gaussianPair(rng)
  return {
    x: center.x + dx * SCATTER_XZ,
    y: dy * SCATTER_Y,
    z: center.z + dz * SCATTER_XZ,
  }
}

// Returns a deterministic phase offset in [0, 2π) for per-star animation.
export function computePhaseOffset(stockIndex: number): number {
  return mulberry32(phaseSeed(stockIndex))() * Math.PI * 2
}

export function buildGalaxy(stocks: StockDefinition[]): StockStar[] {
  return stocks.map((stock, index) => ({
    ...stock,
    position:    computeStarPosition(index, stock.sector),
    color:       SECTOR_COLORS[stock.sector],
    radius:      MARKET_CAP_RADII[stock.marketCapTier],
    phaseOffset: computePhaseOffset(index),
  }))
}

import { SECTOR_COLORS, MARKET_CAP_RADII } from '../types/market'
import type { Sector, MarketCapTier } from '../types/market'
import type { Series } from '../types/series'
import { computeStarPosition, computePhaseOffset } from './positioning'

// A star as the renderer needs it: invariant identity + visual properties +
// its index into the series universe (and thus into the live-position
// buffer). Measured positions are NOT stored here — they come from the
// series frames via the replay driver.
export interface RenderStar {
  index: number
  ticker: string
  name: string
  sector: Sector
  marketCapTier: MarketCapTier
  color: string
  radius: number
  phaseOffset: number
}

export interface SeriesGalaxy {
  stars: RenderStar[]
  // Flat designed-layout positions (Phase 1 artistic spiral), nStars×3,
  // for the Designed↔Measured morph. Time-invariant.
  designedFlat: Float32Array
}

// Builds the render model from a series' invariant universe. Designed
// positions come from the Phase 1 algorithm (deterministic per index);
// colour/radius from sector/cap tier.
export function buildSeriesGalaxy(series: Series): SeriesGalaxy {
  const { tickers, names, sectors, cap_tiers } = series.universe
  const designedFlat = new Float32Array(tickers.length * 3)

  const stars: RenderStar[] = tickers.map((ticker, i) => {
    const sector = sectors[i]
    const designed = computeStarPosition(i, sector)
    designedFlat[i * 3] = designed.x
    designedFlat[i * 3 + 1] = designed.y
    designedFlat[i * 3 + 2] = designed.z
    return {
      index: i,
      ticker,
      name: names[i],
      sector,
      marketCapTier: cap_tiers[i],
      color: SECTOR_COLORS[sector],
      radius: MARKET_CAP_RADII[cap_tiers[i]],
      phaseOffset: computePhaseOffset(i),
    }
  })

  return { stars, designedFlat }
}

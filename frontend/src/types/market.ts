// Ten GICS-style sectors — matches the backend universe the canonical
// artifact is built from. The original Phase 1 five are the first five.
export type Sector =
  | 'technology'
  | 'finance'
  | 'healthcare'
  | 'energy'
  | 'consumer'
  | 'industrials'
  | 'materials'
  | 'utilities'
  | 'communications'
  | 'real_estate'

export type MarketCapTier = 'large' | 'mid' | 'small'

export interface StockDefinition {
  ticker: string
  name: string
  sector: Sector
  marketCapTier: MarketCapTier
}

export interface StarPosition {
  x: number
  y: number
  z: number
}

export interface StockStar extends StockDefinition {
  position: StarPosition
  color: string
  radius: number
  phaseOffset: number  // animation phase in [0, 2π), deterministic per star
}

// A node's structural role within the MST, computed in the backend.
export type NodeRole = 'hub' | 'bridge' | 'peripheral' | 'normal'

// Phase 2B: a star carrying BOTH layouts so the Designed↔Measured toggle
// can morph between them. `designed` is the Phase 1 artistic spiral
// position; `measured` is the correlation-derived position from the
// canonical artifact. `degree`/`role` describe its place in the MST.
export interface GalaxyStar extends StockDefinition {
  designed: StarPosition
  measured: StarPosition
  color: string
  radius: number
  phaseOffset: number
  degree: number
  role: NodeRole
}

export const SECTOR_COLORS: Record<Sector, string> = {
  technology:     '#4fc3f7',  // sky blue
  finance:        '#69f0ae',  // mint green
  healthcare:     '#ff6b9d',  // rose
  energy:         '#ffca28',  // amber
  consumer:       '#ce93d8',  // orchid
  industrials:    '#ff8a65',  // burnt orange
  materials:      '#a1887f',  // taupe
  utilities:      '#90a4ae',  // slate
  communications: '#7986cb',  // indigo
  real_estate:    '#4db6ac',  // teal
}

export const MARKET_CAP_RADII: Record<MarketCapTier, number> = {
  large: 0.6,
  mid:   0.4,
  small: 0.25,
}

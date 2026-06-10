export type Sector = 'technology' | 'finance' | 'healthcare' | 'energy' | 'consumer'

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

export const SECTOR_COLORS: Record<Sector, string> = {
  technology: '#4fc3f7',
  finance:    '#69f0ae',
  healthcare: '#ff6b9d',
  energy:     '#ffca28',
  consumer:   '#ce93d8',
}

export const MARKET_CAP_RADII: Record<MarketCapTier, number> = {
  large: 0.6,
  mid:   0.4,
  small: 0.25,
}

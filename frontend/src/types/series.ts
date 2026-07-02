import type { Sector, MarketCapTier, NodeRole } from './market'

// Mirrors the Phase 2C temporal series artifact (schema 2c.x). Invariant
// per-star metadata lives once in `universe`; each frame carries only what
// changes. Edges are index pairs into universe.tickers order.

export interface SeriesUniverse {
  tickers: string[]
  names: string[]
  sectors: Sector[]
  cap_tiers: MarketCapTier[]
}

export interface SeriesFrameSummary {
  n_observations: number
  mean_pairwise_correlation: number
  median_pairwise_correlation: number
  shrinkage_alpha: number
  embedding_stress_1: number
  n_edges: number
  alignment_error: number
}

export interface SeriesFrame {
  window_end: string // ISO date
  positions: number[][] // [nStars][3]
  degree: number[]
  role: NodeRole[]
  edges: [number, number, number][] // [i, j, weight]
  summary: SeriesFrameSummary
}

export interface Bookmark {
  id: string
  label: string
  date: string // ISO date
  description: string
}

export interface Series {
  schema_version: string
  pipeline_version: string
  content_hash: string
  config: {
    range_start: string
    range_end: string
    cadence: string
    window_days: number
    [key: string]: unknown
  }
  universe: SeriesUniverse
  frames: SeriesFrame[]
  bookmarks: Bookmark[]
}

export const SUPPORTED_SERIES_SCHEMA_PREFIX = '2c.'

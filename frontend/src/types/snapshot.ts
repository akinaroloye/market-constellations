import type { Sector, MarketCapTier, NodeRole } from './market'

// Mirrors the Phase 2 canonical artifact (schema 2b.x). These types
// describe the artifact as-loaded; the frontend never writes it.

export interface SnapshotStar {
  ticker: string
  name: string
  sector: Sector
  cap_tier: MarketCapTier
  position: { x: number; y: number; z: number }
  degree: number
  role: NodeRole
}

export interface SnapshotEdge {
  a: string
  b: string
  weight: number // Mantegna distance d = √(2(1−ρ)); smaller = more correlated
}

export interface SnapshotSummary {
  n_stars: number
  n_observations: number
  mean_pairwise_correlation: number
  median_pairwise_correlation: number
  shrinkage_alpha: number
  embedding_stress_1: number
  n_edges: number
}

export interface SnapshotConfig {
  window_end: string
  window_days: number
  source: string
  embedding_seed: number
  target_rms_radius: number
  [key: string]: unknown
}

export interface Snapshot {
  schema_version: string
  pipeline_version: string
  content_hash: string
  config: SnapshotConfig
  summary: SnapshotSummary
  stars: SnapshotStar[]
  edges: SnapshotEdge[]
}

// Schema major version this frontend understands. The loader checks the
// artifact's schema_version begins with this prefix.
export const SUPPORTED_SCHEMA_PREFIX = '2b.'

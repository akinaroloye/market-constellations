import { render, screen } from '@testing-library/react'
import MetadataPanel, { formatMetadata } from './MetadataPanel'
import type { Snapshot } from '../../types/snapshot'

const snapshot = {
  schema_version: '2b.1',
  pipeline_version: '0.1.0',
  content_hash: 'abc',
  config: { window_end: '2026-06-12', window_days: 90, source: 'tiingo',
            embedding_seed: 42, target_rms_radius: 40 },
  summary: {
    n_stars: 124, n_observations: 90, mean_pairwise_correlation: 0.074,
    median_pairwise_correlation: 0.072, shrinkage_alpha: 0.211,
    embedding_stress_1: 0.27, n_edges: 123,
  },
  stars: [],
  edges: [],
} as unknown as Snapshot

describe('formatMetadata', () => {
  it('derives all five rows from the artifact, none hardcoded', () => {
    const rows = formatMetadata(snapshot)
    const byLabel = Object.fromEntries(rows.map((r) => [r.label, r.value]))
    expect(byLabel['SNAPSHOT']).toBe('2026-06-12')
    expect(byLabel['ASSETS']).toBe('124')
    expect(byLabel['⟨ρ⟩']).toBe('+0.074')
    expect(byLabel['STRESS']).toBe('0.270')
    expect(byLabel['α']).toBe('0.211')
  })

  it('signs a negative mean correlation', () => {
    const negative = {
      ...snapshot,
      summary: { ...snapshot.summary, mean_pairwise_correlation: -0.05 },
    }
    const rows = formatMetadata(negative)
    expect(rows.find((r) => r.label === '⟨ρ⟩')?.value).toBe('-0.050')
  })

  it('tracks artifact values rather than fixed strings', () => {
    const other = {
      ...snapshot,
      config: { ...snapshot.config, window_end: '2025-01-15' },
      summary: { ...snapshot.summary, n_stars: 50 },
    }
    const rows = formatMetadata(other)
    expect(rows.find((r) => r.label === 'SNAPSHOT')?.value).toBe('2025-01-15')
    expect(rows.find((r) => r.label === 'ASSETS')?.value).toBe('50')
  })
})

describe('MetadataPanel', () => {
  it('renders the artifact values', () => {
    render(<MetadataPanel snapshot={snapshot} active />)
    expect(screen.getByText('2026-06-12')).toBeInTheDocument()
    expect(screen.getByText('124')).toBeInTheDocument()
    expect(screen.getByText('+0.074')).toBeInTheDocument()
  })
})

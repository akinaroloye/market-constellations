import { validateSnapshot, loadCanonicalSnapshot, SnapshotError } from './loadSnapshot'

// A minimal valid artifact used as a base; tests mutate clones to break it.
function validRaw() {
  return {
    schema_version: '2b.1',
    pipeline_version: '0.1.0',
    content_hash: 'abc',
    config: { window_end: '2026-06-12', window_days: 90, source: 'tiingo',
              embedding_seed: 42, target_rms_radius: 40 },
    summary: {
      n_stars: 2, n_observations: 90, mean_pairwise_correlation: 0.074,
      median_pairwise_correlation: 0.072, shrinkage_alpha: 0.21,
      embedding_stress_1: 0.27, n_edges: 1,
    },
    stars: [
      { ticker: 'AAA', name: 'Alpha', sector: 'technology', cap_tier: 'large',
        position: { x: 1, y: 2, z: 3 }, degree: 1, role: 'peripheral' },
      { ticker: 'BBB', name: 'Beta', sector: 'real_estate', cap_tier: 'mid',
        position: { x: -1, y: 0, z: 4 }, degree: 1, role: 'peripheral' },
    ],
    edges: [{ a: 'AAA', b: 'BBB', weight: 0.9 }],
  }
}

describe('validateSnapshot', () => {
  it('accepts a well-formed artifact and returns it typed', () => {
    const snap = validateSnapshot(validRaw())
    expect(snap.stars).toHaveLength(2)
    expect(snap.edges).toHaveLength(1)
    expect(snap.summary.n_stars).toBe(2)
  })

  it('rejects a non-object', () => {
    expect(() => validateSnapshot(null)).toThrow(SnapshotError)
    expect(() => validateSnapshot(42)).toThrow(/not an object/)
  })

  it('rejects an unsupported schema version', () => {
    const raw = { ...validRaw(), schema_version: '2a.1' }
    expect(() => validateSnapshot(raw)).toThrow(/unsupported schema_version/)
  })

  it('rejects a missing schema version', () => {
    const raw = validRaw() as Record<string, unknown>
    delete raw.schema_version
    expect(() => validateSnapshot(raw)).toThrow(/missing schema_version/)
  })

  it('rejects a non-finite summary statistic', () => {
    const raw = validRaw()
    // @ts-expect-error deliberately corrupting
    raw.summary.shrinkage_alpha = 'high'
    expect(() => validateSnapshot(raw)).toThrow(/shrinkage_alpha/)
  })

  it('rejects an empty star array', () => {
    const raw = { ...validRaw(), stars: [] }
    expect(() => validateSnapshot(raw)).toThrow(/non-empty/)
  })

  it('rejects a duplicate ticker', () => {
    const raw = validRaw()
    raw.stars[1].ticker = 'AAA'
    expect(() => validateSnapshot(raw)).toThrow(/duplicate ticker AAA/)
  })

  it('rejects an invalid sector', () => {
    const raw = validRaw()
    raw.stars[0].sector = 'crypto'
    expect(() => validateSnapshot(raw)).toThrow(/invalid sector/)
  })

  it('rejects a star with a non-finite coordinate', () => {
    const raw = validRaw()
    raw.stars[0].position.x = NaN
    expect(() => validateSnapshot(raw)).toThrow(/finite x, y, z/)
  })

  it('rejects an edge referencing an unknown ticker', () => {
    const raw = validRaw()
    raw.edges[0].b = 'ZZZ'
    expect(() => validateSnapshot(raw)).toThrow(/unknown ticker/)
  })

  it('rejects an invalid node role', () => {
    const raw = validRaw()
    raw.stars[0].role = 'megahub'
    expect(() => validateSnapshot(raw)).toThrow(/invalid role/)
  })

  it('rejects a non-finite degree', () => {
    const raw = validRaw()
    // @ts-expect-error deliberately corrupting
    raw.stars[0].degree = 'lots'
    expect(() => validateSnapshot(raw)).toThrow(/degree/)
  })
})

describe('loadCanonicalSnapshot', () => {
  it('loads and validates the bundled canonical artifact', () => {
    const snap = loadCanonicalSnapshot()
    expect(snap.schema_version.startsWith('2b.')).toBe(true)
    expect(snap.stars.length).toBe(snap.summary.n_stars)
    expect(snap.edges.length).toBe(snap.summary.n_edges)
    // A spanning tree over N nodes has N-1 edges.
    expect(snap.edges.length).toBe(snap.stars.length - 1)
  })
})

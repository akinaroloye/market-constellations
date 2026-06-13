import { memo } from 'react'
import type { Snapshot } from '../../types/snapshot'

// Pure formatter — all values sourced from the artifact, none hardcoded.
// Exported for direct testing.
export interface MetadataRow {
  label: string
  value: string
}

export function formatMetadata(snapshot: Snapshot): MetadataRow[] {
  const s = snapshot.summary
  const signed = (n: number) => (n >= 0 ? `+${n.toFixed(3)}` : n.toFixed(3))
  return [
    { label: 'SNAPSHOT', value: snapshot.config.window_end },
    { label: 'ASSETS', value: String(s.n_stars) },
    { label: '⟨ρ⟩', value: signed(s.mean_pairwise_correlation) },
    { label: 'STRESS', value: s.embedding_stress_1.toFixed(3) },
    { label: 'α', value: s.shrinkage_alpha.toFixed(3) },
  ]
}

interface Props {
  snapshot: Snapshot
  // Whether the measured layout is active — the metadata only describes
  // the measured galaxy, so it dims when viewing the designed one.
  active: boolean
}

const containerStyle: React.CSSProperties = {
  position: 'absolute',
  top: 16,
  left: 16,
  fontFamily: "'Courier New', monospace",
  fontSize: 12,
  lineHeight: 1.6,
  color: '#9fb3d1',
  pointerEvents: 'none',
  transition: 'opacity 300ms ease',
  textShadow: '0 0 8px rgba(0,0,0,0.9)',
}

function MetadataPanel({ snapshot, active }: Props) {
  const rows = formatMetadata(snapshot)
  return (
    <div style={{ ...containerStyle, opacity: active ? 0.9 : 0.35 }}>
      {rows.map((row) => (
        <div key={row.label}>
          <span style={{ color: '#5b6b85', display: 'inline-block', width: 88 }}>
            {row.label}
          </span>
          <span style={{ color: '#cfe0f5' }}>{row.value}</span>
        </div>
      ))}
    </div>
  )
}

export default memo(MetadataPanel)

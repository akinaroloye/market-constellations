import { memo } from 'react'

export interface LiveMetrics {
  date: string
  assets: number
  meanCorrelation: number
  stress: number
  shrinkageAlpha: number
}

export interface MetricRow {
  label: string
  value: string
}

// Pure formatter — values come from the interpolated series summary.
export function formatLiveMetrics(m: LiveMetrics): MetricRow[] {
  const signed = (n: number) => (n >= 0 ? `+${n.toFixed(3)}` : n.toFixed(3))
  return [
    { label: 'WINDOW', value: m.date },
    { label: 'ASSETS', value: String(m.assets) },
    { label: '⟨ρ⟩', value: signed(m.meanCorrelation) },
    { label: 'STRESS', value: m.stress.toFixed(3) },
    { label: 'α', value: m.shrinkageAlpha.toFixed(3) },
  ]
}

const containerStyle: React.CSSProperties = {
  position: 'absolute',
  top: 16,
  left: 16,
  fontFamily: "'Courier New', monospace",
  fontSize: 12,
  lineHeight: 1.6,
  pointerEvents: 'none',
  textShadow: '0 0 8px rgba(0,0,0,0.9)',
}

function LiveMetricsPanel({ metrics }: { metrics: LiveMetrics }) {
  return (
    <div style={containerStyle}>
      {formatLiveMetrics(metrics).map((row) => (
        <div key={row.label}>
          <span style={{ color: '#5b6b85', display: 'inline-block', width: 80 }}>
            {row.label}
          </span>
          <span style={{ color: '#cfe0f5' }}>{row.value}</span>
        </div>
      ))}
    </div>
  )
}

export default memo(LiveMetricsPanel)

import { memo } from 'react'

export type GalaxyMode = 'designed' | 'measured'

interface Props {
  mode: GalaxyMode
  onToggle: () => void
}

const wrapStyle: React.CSSProperties = {
  position: 'absolute',
  top: 16,
  right: 16,
  fontFamily: "'Courier New', monospace",
  fontSize: 12,
  display: 'flex',
  border: '1px solid #2a3550',
  borderRadius: 4,
  overflow: 'hidden',
  userSelect: 'none',
}

function segment(active: boolean): React.CSSProperties {
  return {
    padding: '6px 14px',
    cursor: 'pointer',
    color: active ? '#0a0e16' : '#8aa0c0',
    background: active ? '#cfe0f5' : 'transparent',
    transition: 'background 200ms ease, color 200ms ease',
    letterSpacing: 1,
  }
}

// Two-state toggle. Either segment selects its mode; clicking the active
// one is a no-op (idempotent), so it reads as a switch, not a button.
function ModeToggle({ mode, onToggle }: Props) {
  const select = (target: GalaxyMode) => {
    if (target !== mode) onToggle()
  }
  return (
    <div style={wrapStyle}>
      <div style={segment(mode === 'designed')} onClick={() => select('designed')}>
        DESIGNED
      </div>
      <div style={segment(mode === 'measured')} onClick={() => select('measured')}>
        MEASURED
      </div>
    </div>
  )
}

export default memo(ModeToggle)

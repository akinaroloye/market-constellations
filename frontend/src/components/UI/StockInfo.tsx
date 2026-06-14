import type { StockDefinition, NodeRole } from '../../types/market'

interface Props {
  // Only identity + MST-structure fields are displayed.
  stock: (StockDefinition & { degree: number; role: NodeRole }) | null
}

const TIER_LABELS: Record<string, string> = {
  large: 'Large Cap',
  mid:   'Mid Cap',
  small: 'Small Cap',
}

const ROLE_LABELS: Record<NodeRole, string | null> = {
  hub: 'Structural hub',
  bridge: 'Bridge node',
  peripheral: 'Peripheral node',
  normal: null, // no special label — just the connection count
}

// Pure: turns a star's MST role + degree into display lines. Exported for
// testing. `label` is null for ordinary nodes (we still show the count).
export function describeStructure(
  role: NodeRole,
  degree: number,
): { label: string | null; connections: string } {
  const connections = `${degree} MST connection${degree === 1 ? '' : 's'}`
  return { label: ROLE_LABELS[role], connections }
}

export default function StockInfo({ stock }: Props) {
  const visible = stock !== null
  const structure = stock ? describeStructure(stock.role, stock.degree) : null

  return (
    <div
      style={{
        position: 'absolute',
        bottom: '2rem',
        left: '2rem',
        pointerEvents: 'none',
        userSelect: 'none',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(6px)',
        transition: 'opacity 200ms ease, transform 200ms ease',
        color: '#ffffff',
        fontFamily: "'Courier New', monospace",
        letterSpacing: '0.04em',
      }}
    >
      <div style={{ fontSize: '1rem', fontWeight: 'bold', marginBottom: '0.3rem' }}>
        {stock?.ticker}
        <span style={{ opacity: 0.35, margin: '0 0.5rem' }}>·</span>
        {stock?.name}
      </div>
      <div style={{ fontSize: '0.75rem', opacity: 0.55, textTransform: 'capitalize' }}>
        {stock?.sector}
        <span style={{ margin: '0 0.4rem' }}>·</span>
        {stock ? TIER_LABELS[stock.marketCapTier] : ''}
      </div>
      {structure && (
        <div style={{ fontSize: '0.7rem', opacity: 0.5, marginTop: '0.35rem' }}>
          {structure.label && (
            <span style={{ color: '#9fd0ff' }}>
              {structure.label}
              <span style={{ opacity: 0.4, margin: '0 0.4rem' }}>·</span>
            </span>
          )}
          {structure.connections}
        </div>
      )}
    </div>
  )
}

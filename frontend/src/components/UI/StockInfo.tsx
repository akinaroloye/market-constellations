import type { StockDefinition } from '../../types/market'

interface Props {
  // Only identity fields are displayed, so any star shape works.
  stock: StockDefinition | null
}

const TIER_LABELS: Record<string, string> = {
  large: 'Large Cap',
  mid:   'Mid Cap',
  small: 'Small Cap',
}

export default function StockInfo({ stock }: Props) {
  const visible = stock !== null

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
    </div>
  )
}

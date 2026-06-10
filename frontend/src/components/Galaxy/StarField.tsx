import { memo } from 'react'
import Star from './Star'
import type { StockStar } from '../../types/market'

interface Props {
  galaxy: StockStar[]
  selectedTicker: string | null
  onSelect: (ticker: string) => void
}

function StarField({ galaxy, selectedTicker, onSelect }: Props) {
  const hasSelection = selectedTicker !== null
  return (
    <>
      {galaxy.map(star => (
        <Star
          key={star.ticker}
          star={star}
          isSelected={star.ticker === selectedTicker}
          hasSelection={hasSelection}
          onSelect={onSelect}
        />
      ))}
    </>
  )
}

export default memo(StarField)

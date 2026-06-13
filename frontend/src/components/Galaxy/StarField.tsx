import { memo } from 'react'
import Star from './Star'
import type { GalaxyStar } from '../../types/market'

interface Props {
  galaxy: GalaxyStar[]
  selectedTicker: string | null
  onSelect: (ticker: string) => void
  morphRef: React.MutableRefObject<number>
}

function StarField({ galaxy, selectedTicker, onSelect, morphRef }: Props) {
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
          morphRef={morphRef}
        />
      ))}
    </>
  )
}

export default memo(StarField)

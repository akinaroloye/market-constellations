import { memo } from 'react'
import Star from './Star'
import type { RenderStar } from '../../utils/seriesGalaxy'

interface Props {
  stars: RenderStar[]
  selectedTicker: string | null
  onSelect: (ticker: string) => void
  renderedPositions: Float32Array
}

function StarField({ stars, selectedTicker, onSelect, renderedPositions }: Props) {
  const hasSelection = selectedTicker !== null
  return (
    <>
      {stars.map(star => (
        <Star
          key={star.ticker}
          star={star}
          isSelected={star.ticker === selectedTicker}
          hasSelection={hasSelection}
          onSelect={onSelect}
          renderedPositions={renderedPositions}
        />
      ))}
    </>
  )
}

export default memo(StarField)

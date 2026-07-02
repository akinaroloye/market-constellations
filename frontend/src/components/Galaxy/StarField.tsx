import { memo } from 'react'
import Star from './Star'
import type { RenderStar } from '../../utils/seriesGalaxy'

interface Props {
  stars: RenderStar[]
  selectedTicker: string | null
  onSelect: (ticker: string) => void
  renderedPositions: Float32Array
  neighbourFlags: Uint8Array
  dragRef: React.MutableRefObject<boolean>
}

function StarField({
  stars, selectedTicker, onSelect, renderedPositions, neighbourFlags, dragRef,
}: Props) {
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
          neighbourFlags={neighbourFlags}
          dragRef={dragRef}
        />
      ))}
    </>
  )
}

export default memo(StarField)

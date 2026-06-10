import { memo } from 'react'
import { Stars } from '@react-three/drei'

// Ambient star field — provides spatial context so sector clusters read as
// objects in space rather than dots on a black rectangle.
function BackgroundStars() {
  return (
    <Stars
      radius={300}
      depth={60}
      count={5000}
      factor={3}
      saturation={0}
      fade
    />
  )
}

export default memo(BackgroundStars)

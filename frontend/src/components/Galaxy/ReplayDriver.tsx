import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { advancePlayhead, frameBracket, writeInterpolatedPositions } from '../../utils/replay'
import { adaptiveSpeed } from '../../utils/interaction'
import type { SeriesFrame } from '../../types/series'

interface Props {
  frames: SeriesFrame[]
  // Continuous playhead ∈ [0, nFrames-1]; the single source of replay time.
  playheadRef: React.MutableRefObject<number>
  // Designed↔Measured morph ∈ [0,1] (0 = designed spiral, 1 = measured).
  morphRef: React.MutableRefObject<number>
  // Time-invariant designed layout, nStars×3.
  designedFlat: Float32Array
  // Output buffer the renderer reads (nStars×3), reused every frame.
  renderedPositions: Float32Array
  playing: boolean
  speed: number // base frames per second
  // Median per-frame displacement; adaptive playback slows turbulent frames.
  referenceDisplacement: number
  loop?: boolean
}

// Null-rendered driver. Once per frame it (1) advances the playhead when
// playing, (2) interpolates the measured layout between the two bracketing
// frames, and (3) morphs designed→measured — writing the final rendered
// positions into a shared buffer. Stars, edges, camera and metrics all read
// downstream of this: no per-frame React state, no re-renders.
export default function ReplayDriver({
  frames, playheadRef, morphRef, designedFlat, renderedPositions,
  playing, speed, referenceDisplacement, loop = false,
}: Props) {
  const live = useMemo(
    () => new Float32Array(renderedPositions.length),
    [renderedPositions.length],
  )

  useFrame((_, delta) => {
    const n = frames.length
    if (playing) {
      // Adaptive: spend more time on turbulent frames, glide through calm.
      const displacement = frames[frameBracket(playheadRef.current, n).i].summary.alignment_error
      const fps = adaptiveSpeed(speed, displacement, referenceDisplacement)
      playheadRef.current = advancePlayhead(playheadRef.current, fps, delta, n, loop)
    }
    const { i, j, t } = frameBracket(playheadRef.current, n)
    writeInterpolatedPositions(live, frames[i].positions, frames[j].positions, t)

    const morph = morphRef.current
    for (let k = 0; k < renderedPositions.length; k++) {
      const d = designedFlat[k]
      renderedPositions[k] = d + (live[k] - d) * morph
    }
  })
  return null
}

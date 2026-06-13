import { useFrame } from '@react-three/fiber'
import { morphStep } from '../../utils/morph'

interface Props {
  // Mutable shared morph value in [0,1]: 0 = designed, 1 = measured.
  morphRef: React.MutableRefObject<number>
  // Target the morph eases toward (0 or 1), set by the mode toggle.
  target: number
}

// Null-rendered driver: eases the shared morph scalar toward the target
// each frame. Stars and edges read morphRef independently — this is the
// single source of the transition's progress.
export default function MorphDriver({ morphRef, target }: Props) {
  useFrame((_, delta) => {
    morphRef.current = morphStep(morphRef.current, target, delta)
  })
  return null
}

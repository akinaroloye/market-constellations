import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { StarPosition } from '../../types/market'

// Camera approaches to this distance from the selected star.
const APPROACH_DISTANCE = 30
// Fraction of remaining distance closed per frame (~60fps → reaches 95% in ~50 frames).
const LERP_FACTOR = 0.05

interface Props {
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  selectedPosition: StarPosition | null
}

// Null-rendered R3F component. When a star is selected, smoothly moves the
// camera toward it and re-centers the orbit target on it.
// When nothing is selected, the camera stays where it is.
export default function CameraRig({ controlsRef, selectedPosition }: Props) {
  const { camera } = useThree()

  // Pre-allocated vectors — reused every frame to avoid GC pressure.
  const targetVec  = useRef(new Vector3())
  const dirVec     = useRef(new Vector3())
  const approachVec = useRef(new Vector3())

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls || !selectedPosition) return

    targetVec.current.set(selectedPosition.x, selectedPosition.y, selectedPosition.z)

    // Lerp the orbit pivot toward the selected star.
    controls.target.lerp(targetVec.current, LERP_FACTOR)

    // Approach from the camera's current direction; stop at APPROACH_DISTANCE.
    dirVec.current.copy(camera.position).sub(targetVec.current)
    if (dirVec.current.length() > APPROACH_DISTANCE) {
      approachVec.current
        .copy(targetVec.current)
        .addScaledVector(dirVec.current.normalize(), APPROACH_DISTANCE)
      camera.position.lerp(approachVec.current, LERP_FACTOR)
    }

    controls.update()
  })

  return null
}

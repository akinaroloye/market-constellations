import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { GalaxyStar } from '../../types/market'

// Camera approaches to this distance from the selected star.
const APPROACH_DISTANCE = 30
// Fraction of remaining distance closed per frame (~60fps → reaches 95% in ~50 frames).
const LERP_FACTOR = 0.05

interface Props {
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  selectedStar: GalaxyStar | null
  // Shared morph scalar so the camera tracks the selected star's LIVE
  // position as the galaxy reshapes during a Designed↔Measured transition.
  morphRef: React.MutableRefObject<number>
}

// Null-rendered R3F component. When a star is selected, smoothly moves the
// camera toward its current (morphed) position and re-centers the orbit
// target on it. When nothing is selected, the camera stays where it is.
export default function CameraRig({ controlsRef, selectedStar, morphRef }: Props) {
  const { camera } = useThree()

  // Pre-allocated vectors — reused every frame to avoid GC pressure.
  const targetVec  = useRef(new Vector3())
  const dirVec     = useRef(new Vector3())
  const approachVec = useRef(new Vector3())

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls || !selectedStar) return

    const t = morphRef.current
    const { designed, measured } = selectedStar
    targetVec.current.set(
      designed.x + (measured.x - designed.x) * t,
      designed.y + (measured.y - designed.y) * t,
      designed.z + (measured.z - designed.z) * t,
    )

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

import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'

const APPROACH_DISTANCE = 30
const LERP_FACTOR = 0.05

interface Props {
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  // Index of the selected star, or null. Its LIVE position is read from the
  // shared rendered buffer, so the camera tracks it through replay + morph.
  selectedIndex: number | null
  renderedPositions: Float32Array
}

// Null-rendered R3F component. When a star is selected, smoothly moves the
// camera toward its current position and re-centers the orbit target on it.
export default function CameraRig({ controlsRef, selectedIndex, renderedPositions }: Props) {
  const { camera } = useThree()
  const targetVec  = useRef(new Vector3())
  const dirVec     = useRef(new Vector3())
  const approachVec = useRef(new Vector3())

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls || selectedIndex === null) return

    const o = selectedIndex * 3
    targetVec.current.set(renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2])

    controls.target.lerp(targetVec.current, LERP_FACTOR)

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

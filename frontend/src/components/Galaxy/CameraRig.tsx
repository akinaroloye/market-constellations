import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { framingDistance } from '../../utils/interaction'

const CAMERA_FOV = 65
const OVERVIEW_DISTANCE = 105
const LERP = 0.06
// Neighbourhood radius floor so a very tight cluster still frames sensibly.
const MIN_NEIGHBOURHOOD_RADIUS = 12
const SETTLE_EPS_DISTANCE = 2
const SETTLE_EPS_TARGET = 0.6

interface Props {
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  selectedIndex: number | null
  renderedPositions: Float32Array
  neighbourFlags: Uint8Array
  // Set true by a deselect; drives the one-shot return to overview and is
  // cleared when the user grabs the camera (see GalaxyScene) or on arrival.
  returningRef: React.MutableRefObject<boolean>
}

// Frames the SELECTED STAR PLUS ITS WHOLE NEIGHBOURHOOD — distance is
// derived from the neighbourhood's spatial extent, not a fixed number, so
// selection optimises for understanding the local network. Deselecting
// eases back to the overview while preserving the orbital angle, and yields
// the instant the user takes the camera.
export default function CameraRig({
  controlsRef, selectedIndex, renderedPositions, neighbourFlags, returningRef,
}: Props) {
  const { camera } = useThree()
  const target = useRef(new Vector3())
  const dir = useRef(new Vector3())
  const desiredPos = useRef(new Vector3())
  const prevSelected = useRef<number | null>(null)
  const framed = useRef(false)

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls) return

    if (selectedIndex !== null) {
      if (prevSelected.current !== selectedIndex) {
        prevSelected.current = selectedIndex
        framed.current = false // re-frame on a new selection
      }
      const o = selectedIndex * 3
      target.current.set(renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2])

      // Neighbourhood extent = farthest neighbour from the selected star.
      let radius = MIN_NEIGHBOURHOOD_RADIUS
      for (let k = 0; k < neighbourFlags.length; k++) {
        if (neighbourFlags[k] !== 1) continue
        const p = k * 3
        const dx = renderedPositions[p] - target.current.x
        const dy = renderedPositions[p + 1] - target.current.y
        const dz = renderedPositions[p + 2] - target.current.z
        radius = Math.max(radius, Math.hypot(dx, dy, dz))
      }
      const desiredDistance = framingDistance(radius, CAMERA_FOV)

      // Always keep the star centred (it may drift during replay)...
      controls.target.lerp(target.current, LERP)
      // ...but only pull distance to the framing until settled, then release
      // zoom to the user so we never fight their scroll.
      const distance = camera.position.distanceTo(target.current)
      if (!framed.current) {
        dir.current.copy(camera.position).sub(target.current).normalize()
        desiredPos.current.copy(target.current).addScaledVector(dir.current, desiredDistance)
        camera.position.lerp(desiredPos.current, LERP)
        if (Math.abs(distance - desiredDistance) < SETTLE_EPS_DISTANCE) framed.current = true
      }
      controls.update()
      return
    }

    // OVERVIEW return (one-shot; yields to user via returningRef).
    prevSelected.current = null
    framed.current = false
    if (returningRef.current) {
      target.current.set(0, 0, 0)
      controls.target.lerp(target.current, LERP)
      dir.current.copy(camera.position).normalize()
      desiredPos.current.copy(dir.current).multiplyScalar(OVERVIEW_DISTANCE)
      camera.position.lerp(desiredPos.current, LERP)

      const targetDone = controls.target.length() < SETTLE_EPS_TARGET
      const distDone = Math.abs(camera.position.length() - OVERVIEW_DISTANCE) < SETTLE_EPS_DISTANCE
      if (targetDone && distDone) returningRef.current = false
      controls.update()
    }
  })

  return null
}

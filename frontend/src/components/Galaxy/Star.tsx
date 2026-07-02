import { useRef, memo } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import type { Mesh, MeshStandardMaterial } from 'three'
import type { RenderStar } from '../../utils/seriesGalaxy'

const PULSE_AMPLITUDE = 0.015
const PULSE_FREQUENCY = 0.3

const EMISSIVE_DEFAULT  = 0.9
const EMISSIVE_SELECTED = 1.8
const EMISSIVE_DIMMED   = 0.55
const EMISSIVE_LERP     = 0.06

interface Props {
  star: RenderStar
  isSelected: boolean
  hasSelection: boolean
  onSelect: (ticker: string) => void
  // Shared rendered-positions buffer (nStars×3), written each frame by the
  // ReplayDriver (measured-interpolation composed with the morph).
  renderedPositions: Float32Array
}

function Star({ star, isSelected, hasSelection, onSelect, renderedPositions }: Props) {
  const meshRef = useRef<Mesh | null>(null)
  const matRef  = useRef<MeshStandardMaterial | null>(null)
  const { index, color, radius, phaseOffset } = star
  const o = index * 3

  useFrame(({ clock }) => {
    if (!meshRef.current || !matRef.current) return

    // Position: read this star's slice of the shared rendered buffer.
    meshRef.current.position.set(
      renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2],
    )

    // Pulse: gentle deterministic breathing, independent per star.
    const scale = 1 + PULSE_AMPLITUDE * Math.sin(
      clock.getElapsedTime() * PULSE_FREQUENCY + phaseOffset,
    )
    meshRef.current.scale.setScalar(scale)

    const target = isSelected
      ? EMISSIVE_SELECTED
      : hasSelection ? EMISSIVE_DIMMED : EMISSIVE_DEFAULT
    matRef.current.emissiveIntensity = MathUtils.lerp(
      matRef.current.emissiveIntensity, target, EMISSIVE_LERP,
    )
  })

  return (
    <mesh
      ref={meshRef}
      position={[renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2]]}
      onClick={(e) => { e.stopPropagation(); onSelect(star.ticker) }}
    >
      <sphereGeometry args={[radius, 8, 8]} />
      <meshStandardMaterial
        ref={matRef}
        color={color}
        emissive={color}
        emissiveIntensity={EMISSIVE_DEFAULT}
        roughness={0.4}
      />
    </mesh>
  )
}

export default memo(Star)

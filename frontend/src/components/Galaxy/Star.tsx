import { useRef, memo } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import type { Mesh, MeshStandardMaterial } from 'three'
import type { GalaxyStar } from '../../types/market'

const PULSE_AMPLITUDE = 0.015
const PULSE_FREQUENCY = 0.3

// Emissive intensity targets for each visual state.
const EMISSIVE_DEFAULT  = 0.9
const EMISSIVE_SELECTED = 1.8
const EMISSIVE_DIMMED   = 0.55  // non-selected while another star is active
const EMISSIVE_LERP     = 0.06

interface Props {
  star: GalaxyStar
  isSelected: boolean
  hasSelection: boolean
  onSelect: (ticker: string) => void
  // Shared morph scalar in [0,1]: 0 = designed layout, 1 = measured.
  morphRef: React.MutableRefObject<number>
}

function Star({ star, isSelected, hasSelection, onSelect, morphRef }: Props) {
  const meshRef = useRef<Mesh | null>(null)
  const matRef  = useRef<MeshStandardMaterial | null>(null)
  const { designed, measured, color, radius, phaseOffset } = star

  useFrame(({ clock }) => {
    if (!meshRef.current || !matRef.current) return

    // Position: interpolate designed→measured by the shared morph scalar.
    const t = morphRef.current
    meshRef.current.position.set(
      designed.x + (measured.x - designed.x) * t,
      designed.y + (measured.y - designed.y) * t,
      designed.z + (measured.z - designed.z) * t,
    )

    // Pulse: gentle deterministic breathing, independent per star.
    const scale = 1 + PULSE_AMPLITUDE * Math.sin(
      clock.getElapsedTime() * PULSE_FREQUENCY + phaseOffset,
    )
    meshRef.current.scale.setScalar(scale)

    const target = isSelected
      ? EMISSIVE_SELECTED
      : hasSelection
        ? EMISSIVE_DIMMED
        : EMISSIVE_DEFAULT

    matRef.current.emissiveIntensity = MathUtils.lerp(
      matRef.current.emissiveIntensity,
      target,
      EMISSIVE_LERP,
    )
  })

  return (
    <mesh
      ref={meshRef}
      position={[designed.x, designed.y, designed.z]}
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

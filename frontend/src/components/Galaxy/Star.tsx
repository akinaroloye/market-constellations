import { useRef, memo } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import type { Mesh, MeshStandardMaterial } from 'three'
import type { RenderStar } from '../../utils/seriesGalaxy'

const PULSE_AMPLITUDE = 0.015
const PULSE_FREQUENCY = 0.3

// Gentle neighbour pulse — a slow, low-amplitude breath that links the
// neighbour list text to its star. Not a glow, not a flash.
const NEIGHBOUR_PULSE_AMPLITUDE = 0.07
const NEIGHBOUR_PULSE_FREQUENCY = 1.6

// Focus mode shrinks non-neighbour stars so the selected neighbourhood
// dominates (size, not brightness — a scientific-viz convention).
const FOCUS_SHRINK = 0.82
const HOVER_LIFT = 0.08
const SCALE_LERP = 0.1

const EMISSIVE_SELECTED = 1.8
const EMISSIVE_HOVER    = 1.2
const EMISSIVE_NEIGHBOUR = 1.0
const EMISSIVE_DEFAULT  = 0.9
const EMISSIVE_OTHER    = 0.45 // non-neighbour while focused
const EMISSIVE_LERP     = 0.08

interface Props {
  star: RenderStar
  isSelected: boolean
  hasSelection: boolean
  onSelect: (ticker: string) => void
  renderedPositions: Float32Array
  // 1 if this star is a 1-hop neighbour of the current selection.
  neighbourFlags: Uint8Array
  // True while a pointer drag (orbit) is in progress — suppresses click.
  dragRef: React.MutableRefObject<boolean>
}

function Star({
  star, isSelected, hasSelection, onSelect, renderedPositions, neighbourFlags, dragRef,
}: Props) {
  const meshRef = useRef<Mesh | null>(null)
  const matRef  = useRef<MeshStandardMaterial | null>(null)
  const focusScaleRef = useRef(1)
  const hoverScaleRef = useRef(0)
  const hoveredRef = useRef(false)
  const { index, color, radius, phaseOffset } = star
  const o = index * 3

  useFrame(({ clock }) => {
    if (!meshRef.current || !matRef.current) return
    const t = clock.getElapsedTime()
    const isNeighbour = neighbourFlags[index] === 1

    meshRef.current.position.set(renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2])

    // Focus-mode size target: full for selected/neighbours, shrunk for others.
    const focusTarget = !hasSelection || isSelected || isNeighbour ? 1 : FOCUS_SHRINK
    focusScaleRef.current = MathUtils.lerp(focusScaleRef.current, focusTarget, SCALE_LERP)
    hoverScaleRef.current = MathUtils.lerp(hoverScaleRef.current, hoveredRef.current ? 1 : 0, SCALE_LERP)

    const breathing = PULSE_AMPLITUDE * Math.sin(t * PULSE_FREQUENCY + phaseOffset)
    const neighbourPulse = isNeighbour
      ? NEIGHBOUR_PULSE_AMPLITUDE * Math.sin(t * NEIGHBOUR_PULSE_FREQUENCY + phaseOffset)
      : 0
    meshRef.current.scale.setScalar(
      focusScaleRef.current * (1 + breathing + neighbourPulse + HOVER_LIFT * hoverScaleRef.current),
    )

    const emissiveTarget = isSelected
      ? EMISSIVE_SELECTED
      : hoveredRef.current
        ? EMISSIVE_HOVER
        : hasSelection
          ? (isNeighbour ? EMISSIVE_NEIGHBOUR : EMISSIVE_OTHER)
          : EMISSIVE_DEFAULT
    matRef.current.emissiveIntensity = MathUtils.lerp(
      matRef.current.emissiveIntensity, emissiveTarget, EMISSIVE_LERP,
    )
  })

  return (
    <mesh
      ref={meshRef}
      position={[renderedPositions[o], renderedPositions[o + 1], renderedPositions[o + 2]]}
      onClick={(e) => {
        if (dragRef.current) return // it was an orbit, not a click
        e.stopPropagation()
        onSelect(star.ticker)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        hoveredRef.current = true
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        hoveredRef.current = false
        document.body.style.cursor = ''
      }}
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

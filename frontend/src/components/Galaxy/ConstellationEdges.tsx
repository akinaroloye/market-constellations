import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending } from 'three'
import type { BufferAttribute, BufferGeometry } from 'three'
import type { GalaxyStar } from '../../types/market'
import type { GalaxyEdge } from '../../utils/galaxy'
import { edgeTouches } from '../../utils/galaxy'

// Per-vertex RGB lets one LineSegments draw the whole MST while emphasis
// is expressed through brightness — no second draw call, no per-edge
// opacity. Kept dim so the constellation reads as faint filaments behind
// the stars, never as a network diagram.
const BASE: [number, number, number] = [0.26, 0.34, 0.5]   // faint cool grey-blue
const FADED: [number, number, number] = [0.12, 0.16, 0.24] // non-incident while selecting
const HIGHLIGHT: [number, number, number] = [0.75, 0.9, 1.0] // local constellation

interface Props {
  stars: GalaxyStar[]
  edges: GalaxyEdge[]
  morphRef: React.MutableRefObject<number>
  selectedTicker: string | null
}

export default function ConstellationEdges({ stars, edges, morphRef, selectedTicker }: Props) {
  const geomRef = useRef<BufferGeometry | null>(null)

  // Preallocated buffers: two vertices per edge, three floats per vertex.
  const { positions, colors } = useMemo(() => {
    const n = edges.length * 2 * 3
    return { positions: new Float32Array(n), colors: new Float32Array(n) }
  }, [edges.length])

  // Recompute vertex colours only when the selection changes.
  useEffect(() => {
    for (let i = 0; i < edges.length; i++) {
      const incident = selectedTicker !== null && edgeTouches(edges[i], selectedTicker)
      const rgb = selectedTicker === null ? BASE : incident ? HIGHLIGHT : FADED
      const o = i * 6
      colors[o + 0] = rgb[0]; colors[o + 1] = rgb[1]; colors[o + 2] = rgb[2]
      colors[o + 3] = rgb[0]; colors[o + 4] = rgb[1]; colors[o + 5] = rgb[2]
    }
    const attr = geomRef.current?.attributes.color as BufferAttribute | undefined
    if (attr) attr.needsUpdate = true
  }, [edges, colors, selectedTicker])

  // Endpoints follow the morph each frame so edges stay attached to stars
  // through the Designed↔Measured transition.
  useFrame(() => {
    const t = morphRef.current
    for (let i = 0; i < edges.length; i++) {
      const a = stars[edges[i].aIndex]
      const b = stars[edges[i].bIndex]
      const o = i * 6
      positions[o + 0] = a.designed.x + (a.measured.x - a.designed.x) * t
      positions[o + 1] = a.designed.y + (a.measured.y - a.designed.y) * t
      positions[o + 2] = a.designed.z + (a.measured.z - a.designed.z) * t
      positions[o + 3] = b.designed.x + (b.measured.x - b.designed.x) * t
      positions[o + 4] = b.designed.y + (b.measured.y - b.designed.y) * t
      positions[o + 5] = b.designed.z + (b.measured.z - b.designed.z) * t
    }
    const attr = geomRef.current?.attributes.position as BufferAttribute | undefined
    if (attr) attr.needsUpdate = true
  })

  return (
    <lineSegments>
      <bufferGeometry ref={geomRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        vertexColors
        transparent
        opacity={0.55}
        blending={AdditiveBlending}
        depthWrite={false}
      />
    </lineSegments>
  )
}

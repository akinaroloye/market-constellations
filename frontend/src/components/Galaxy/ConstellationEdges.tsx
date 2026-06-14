import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Color } from 'three'
import type { BufferAttribute, BufferGeometry } from 'three'
import type { GalaxyStar } from '../../types/market'
import type { GalaxyEdge } from '../../utils/galaxy'
import { edgeTouches } from '../../utils/galaxy'

// Per-vertex RGB lets one LineSegments draw the whole MST while emphasis
// is expressed through brightness — no second draw call, no per-edge
// opacity.
//
// Brightness is tuned against the bloom luminanceThreshold (0.2): BASE
// sits BELOW it so resting edges read as faint filaments and never bloom
// (galaxy first, graph second); the selected constellation sits well
// ABOVE it so incident edges glow.
type RGB = [number, number, number]
const BASE: RGB = [0.16, 0.21, 0.31]   // faint cool grey-blue, below bloom threshold
const FADED: RGB = [0.05, 0.06, 0.09]  // non-incident while selecting — nearly vanishes
const HIGHLIGHT_WHITE: RGB = [0.95, 1.0, 1.0]  // local constellation, blooms
// How far the highlight is tinted toward the selected star's sector colour.
// Restrained — identity, not decoration.
const SECTOR_TINT = 0.3

interface Props {
  stars: GalaxyStar[]
  edges: GalaxyEdge[]
  morphRef: React.MutableRefObject<number>
  selectedTicker: string | null
  // Sector colour of the selected star; the highlight inherits a hint of it.
  selectedColor: string | null
}

export default function ConstellationEdges({
  stars, edges, morphRef, selectedTicker, selectedColor,
}: Props) {
  const geomRef = useRef<BufferGeometry | null>(null)
  const tintColor = useMemo(() => new Color(), [])

  // Preallocated buffers: two vertices per edge, three floats per vertex.
  const { positions, colors } = useMemo(() => {
    const n = edges.length * 2 * 3
    return { positions: new Float32Array(n), colors: new Float32Array(n) }
  }, [edges.length])

  // Recompute vertex colours only when the selection (or its colour) changes.
  useEffect(() => {
    // Highlight = mostly white with a restrained lean toward the sector colour.
    let highlight: RGB = HIGHLIGHT_WHITE
    if (selectedColor) {
      tintColor.set(selectedColor)
      highlight = [
        HIGHLIGHT_WHITE[0] * (1 - SECTOR_TINT) + tintColor.r * SECTOR_TINT,
        HIGHLIGHT_WHITE[1] * (1 - SECTOR_TINT) + tintColor.g * SECTOR_TINT,
        HIGHLIGHT_WHITE[2] * (1 - SECTOR_TINT) + tintColor.b * SECTOR_TINT,
      ]
    }
    for (let i = 0; i < edges.length; i++) {
      const incident = selectedTicker !== null && edgeTouches(edges[i], selectedTicker)
      const rgb = selectedTicker === null ? BASE : incident ? highlight : FADED
      const o = i * 6
      colors[o + 0] = rgb[0]; colors[o + 1] = rgb[1]; colors[o + 2] = rgb[2]
      colors[o + 3] = rgb[0]; colors[o + 4] = rgb[1]; colors[o + 5] = rgb[2]
    }
    const attr = geomRef.current?.attributes.color as BufferAttribute | undefined
    if (attr) attr.needsUpdate = true
  }, [edges, colors, selectedTicker, selectedColor, tintColor])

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

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Color } from 'three'
import type { BufferAttribute, BufferGeometry } from 'three'
import type { SeriesFrame } from '../../types/series'
import { frameBracket, unionEdges, edgeAlpha } from '../../utils/replay'
import type { UnionEdge } from '../../utils/replay'

// Faint by default and below the bloom threshold (galaxy first, graph
// second); the selected star's incident edges brighten above it (glow)
// while the rest fade. Alpha is folded into the additive vertex colour, so
// an edge appearing/disappearing across frames dims smoothly to/from black.
type RGB = [number, number, number]
const BASE: RGB = [0.16, 0.21, 0.31]
const FADED: RGB = [0.05, 0.06, 0.09]
const HIGHLIGHT_WHITE: RGB = [0.95, 1.0, 1.0]
const SECTOR_TINT = 0.3

interface Props {
  frames: SeriesFrame[]
  playheadRef: React.MutableRefObject<number>
  // Shared rendered-positions buffer (nStars×3), written by ReplayDriver.
  renderedPositions: Float32Array
  selectedIndex: number | null
  selectedColor: string | null
}

export default function ConstellationEdges({
  frames, playheadRef, renderedPositions, selectedIndex, selectedColor,
}: Props) {
  const geomRef = useRef<BufferGeometry | null>(null)
  const tintColor = useMemo(() => new Color(), [])
  const nStars = renderedPositions.length / 3

  // Upper bound on a two-frame union: |edges(i)| + |edges(j)| ≤ 2(N-1).
  const maxEdges = Math.max(1, 2 * (nStars - 1))
  const { positions, colors } = useMemo(() => ({
    positions: new Float32Array(maxEdges * 2 * 3),
    colors: new Float32Array(maxEdges * 2 * 3),
  }), [maxEdges])

  // Cache the current union; rebuild only when the bracketing frame changes.
  const unionRef = useRef<{ i: number; edges: UnionEdge[] }>({ i: -1, edges: [] })

  useFrame(() => {
    const { i, j, t } = frameBracket(playheadRef.current, frames.length)
    if (unionRef.current.i !== i) {
      unionRef.current = { i, edges: unionEdges(frames[i], frames[j]) }
    }
    const edges = unionRef.current.edges

    // Highlight colour: mostly white, a restrained lean toward sector hue.
    let highlight: RGB = HIGHLIGHT_WHITE
    if (selectedColor) {
      tintColor.set(selectedColor)
      highlight = [
        HIGHLIGHT_WHITE[0] * (1 - SECTOR_TINT) + tintColor.r * SECTOR_TINT,
        HIGHLIGHT_WHITE[1] * (1 - SECTOR_TINT) + tintColor.g * SECTOR_TINT,
        HIGHLIGHT_WHITE[2] * (1 - SECTOR_TINT) + tintColor.b * SECTOR_TINT,
      ]
    }

    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e]
      const a = edge.i * 3
      const b = edge.j * 3
      const alpha = edgeAlpha(edge.inA, edge.inB, t)

      const incident = selectedIndex !== null &&
        (edge.i === selectedIndex || edge.j === selectedIndex)
      const rgb = selectedIndex === null ? BASE : incident ? highlight : FADED

      const o = e * 6
      positions[o] = renderedPositions[a]
      positions[o + 1] = renderedPositions[a + 1]
      positions[o + 2] = renderedPositions[a + 2]
      positions[o + 3] = renderedPositions[b]
      positions[o + 4] = renderedPositions[b + 1]
      positions[o + 5] = renderedPositions[b + 2]

      // Fold transition alpha into the additive colour.
      colors[o] = rgb[0] * alpha; colors[o + 1] = rgb[1] * alpha; colors[o + 2] = rgb[2] * alpha
      colors[o + 3] = rgb[0] * alpha; colors[o + 4] = rgb[1] * alpha; colors[o + 5] = rgb[2] * alpha
    }

    const geom = geomRef.current
    if (geom) {
      geom.setDrawRange(0, edges.length * 2)
      ;(geom.attributes.position as BufferAttribute).needsUpdate = true
      ;(geom.attributes.color as BufferAttribute).needsUpdate = true
    }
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

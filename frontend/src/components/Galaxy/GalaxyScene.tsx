import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import GalacticCore from './GalacticCore'
import StarField from './StarField'
import BackgroundStars from './BackgroundStars'
import CameraRig from './CameraRig'
import MorphDriver from './MorphDriver'
import ConstellationEdges from './ConstellationEdges'
import StockInfo from '../UI/StockInfo'
import MetadataPanel from '../UI/MetadataPanel'
import ModeToggle from '../UI/ModeToggle'
import type { GalaxyMode } from '../UI/ModeToggle'
import { loadCanonicalSnapshot } from '../../utils/loadSnapshot'
import { buildGalaxyStars, buildGalaxyEdges } from '../../utils/galaxy'
import type { GalaxyStar } from '../../types/market'

// Camera elevated above the galactic plane so structure is legible.
const CAMERA_POSITION: [number, number, number] = [0, 28, 105]
const CAMERA_FOV = 65

const RESUME_DELAY_MS = 2000

// ─── InteractionListener ─────────────────────────────────────────────────────
interface ListenerProps {
  onStart: () => void
  onEnd: () => void
}

function InteractionListener({ onStart, onEnd }: ListenerProps) {
  const { gl } = useThree()

  useEffect(() => {
    const el = gl.domElement
    el.addEventListener('pointerdown', onStart)
    el.addEventListener('pointerup', onEnd)
    el.addEventListener('pointerleave', onEnd)
    return () => {
      el.removeEventListener('pointerdown', onStart)
      el.removeEventListener('pointerup', onEnd)
      el.removeEventListener('pointerleave', onEnd)
    }
  }, [gl.domElement, onStart, onEnd])

  return null
}

// ─── GalaxyScene ─────────────────────────────────────────────────────────────

export default function GalaxyScene() {
  const [autoRotate, setAutoRotate]         = useState(true)
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null)
  const [mode, setMode]                     = useState<GalaxyMode>('designed')
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const controlsRef    = useRef<OrbitControlsImpl | null>(null)
  // Shared morph scalar read by stars, edges, and the camera each frame.
  const morphRef       = useRef(0)

  // Artifact is the source of truth: load once, derive stars + edges.
  const snapshot = useMemo(() => loadCanonicalSnapshot(), [])
  const galaxy   = useMemo(() => buildGalaxyStars(snapshot), [snapshot])
  const edges    = useMemo(() => buildGalaxyEdges(snapshot, galaxy), [snapshot, galaxy])

  const selectedStar = useMemo<GalaxyStar | null>(
    () => galaxy.find(s => s.ticker === selectedTicker) ?? null,
    [galaxy, selectedTicker],
  )

  const morphTarget = mode === 'measured' ? 1 : 0

  const handleSelect = useCallback((ticker: string) => setSelectedTicker(ticker), [])
  const handleDeselect = useCallback(() => setSelectedTicker(null), [])
  const handleToggleMode = useCallback(
    () => setMode(m => (m === 'designed' ? 'measured' : 'designed')),
    [],
  )

  const handleInteractionStart = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      clearTimeout(resumeTimerRef.current)
      resumeTimerRef.current = null
    }
    setAutoRotate(false)
  }, [])

  const handleInteractionEnd = useCallback(() => {
    resumeTimerRef.current = setTimeout(() => setAutoRotate(true), RESUME_DELAY_MS)
  }, [])

  // Escape clears selection.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTicker(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        camera={{ position: CAMERA_POSITION, fov: CAMERA_FOV, near: 0.1, far: 2000 }}
        gl={{ antialias: true }}
        onPointerMissed={handleDeselect}
      >
        <color attach="background" args={['#000000']} />

        <ambientLight intensity={0.15} />
        <directionalLight position={[60, 100, 40]} intensity={0.25} color="#ffffff" />

        <BackgroundStars />
        <GalacticCore />
        <StarField
          galaxy={galaxy}
          selectedTicker={selectedTicker}
          onSelect={handleSelect}
          morphRef={morphRef}
        />
        <ConstellationEdges
          stars={galaxy}
          edges={edges}
          morphRef={morphRef}
          selectedTicker={selectedTicker}
          selectedColor={selectedStar?.color ?? null}
        />

        <MorphDriver morphRef={morphRef} target={morphTarget} />

        <InteractionListener
          onStart={handleInteractionStart}
          onEnd={handleInteractionEnd}
        />

        <OrbitControls
          ref={controlsRef}
          autoRotate={autoRotate}
          autoRotateSpeed={0.4}
          enableDamping
          dampingFactor={0.05}
          minDistance={15}
          maxDistance={350}
        />

        <CameraRig
          controlsRef={controlsRef}
          selectedStar={selectedStar}
          morphRef={morphRef}
        />

        <EffectComposer>
          <Bloom
            luminanceThreshold={0.2}
            luminanceSmoothing={0.9}
            intensity={0.8}
            height={300}
          />
        </EffectComposer>
      </Canvas>

      <ModeToggle mode={mode} onToggle={handleToggleMode} />
      <MetadataPanel snapshot={snapshot} active={mode === 'measured'} />
      <StockInfo stock={selectedStar} />
    </div>
  )
}

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import GalacticCore from './GalacticCore'
import StarField from './StarField'
import BackgroundStars from './BackgroundStars'
import CameraRig from './CameraRig'
import StockInfo from '../UI/StockInfo'
import { buildGalaxy } from '../../utils/positioning'
import { STOCKS } from '../../data/stocks'
import type { StockStar } from '../../types/market'

// Camera elevated 28 units above the galactic plane so the spiral arm
// structure is immediately legible. fov=65 keeps all five sector clusters
// inside the frustum without extreme wide-angle distortion.
const CAMERA_POSITION: [number, number, number] = [0, 28, 105]
const CAMERA_FOV = 65

// How long after the user stops interacting before auto-rotation resumes.
const RESUME_DELAY_MS = 2000

// ─── InteractionListener ─────────────────────────────────────────────────────
// Null-rendered component that lives inside the Canvas so it can access
// the WebGL DOM element via useThree. Attaches pointer events to pause /
// schedule resumption of auto-rotation without coupling App to GalaxyScene.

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
  const [autoRotate, setAutoRotate]       = useState(true)
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const controlsRef    = useRef<OrbitControlsImpl | null>(null)

  const galaxy = useMemo(() => buildGalaxy(STOCKS), [])

  const selectedStar = useMemo<StockStar | null>(
    () => galaxy.find(s => s.ticker === selectedTicker) ?? null,
    [galaxy, selectedTicker],
  )

  const handleSelect = useCallback((ticker: string) => {
    setSelectedTicker(ticker)
  }, [])

  const handleDeselect = useCallback(() => {
    setSelectedTicker(null)
  }, [])

  const handleInteractionStart = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      clearTimeout(resumeTimerRef.current)
      resumeTimerRef.current = null
    }
    setAutoRotate(false)
  }, [])

  const handleInteractionEnd = useCallback(() => {
    resumeTimerRef.current = setTimeout(
      () => setAutoRotate(true),
      RESUME_DELAY_MS,
    )
  }, [])

  // Escape key clears selection.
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
        />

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
          selectedPosition={selectedStar?.position ?? null}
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

      <StockInfo stock={selectedStar} />
    </div>
  )
}

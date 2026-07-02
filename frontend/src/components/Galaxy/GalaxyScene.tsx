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
import ReplayDriver from './ReplayDriver'
import ConstellationEdges from './ConstellationEdges'
import ReplayReadout from '../UI/ReplayReadout'
import ModeToggle from '../UI/ModeToggle'
import type { GalaxyMode } from '../UI/ModeToggle'
import ReplayTimeline from '../UI/ReplayTimeline'
import { loadCanonicalSeries } from '../../utils/loadSeries'
import { buildSeriesGalaxy } from '../../utils/seriesGalaxy'

const CAMERA_POSITION: [number, number, number] = [0, 28, 105]
const CAMERA_FOV = 65
const RESUME_DELAY_MS = 2000

interface ListenerProps { onStart: () => void; onEnd: () => void }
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

export default function GalaxyScene() {
  // The series is the source of truth: load once, derive the render model.
  const series = useMemo(() => loadCanonicalSeries(), [])
  const { stars, designedFlat } = useMemo(() => buildSeriesGalaxy(series), [series])
  const frames = series.frames
  const nStars = stars.length
  const lastFrame = frames.length - 1

  const indexOfTicker = useMemo(
    () => new Map(stars.map((s) => [s.ticker, s.index])),
    [stars],
  )

  // Shared, stable render state read every frame by the drivers.
  const renderedPositions = useMemo(() => {
    const buf = new Float32Array(nStars * 3)
    const last = frames[lastFrame].positions // start on the measured "today"
    for (let k = 0; k < nStars; k++) {
      buf[k * 3] = last[k][0]; buf[k * 3 + 1] = last[k][1]; buf[k * 3 + 2] = last[k][2]
    }
    return buf
  }, [nStars, frames, lastFrame])
  const playheadRef = useRef(lastFrame)
  const morphRef = useRef(1) // measured
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [autoRotate, setAutoRotate] = useState(true)
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null)
  const [mode, setMode] = useState<GalaxyMode>('measured')
  const [playing, setPlaying] = useState(false)
  const [speedFps, setSpeedFps] = useState(6)

  const selectedIndex = selectedTicker !== null
    ? indexOfTicker.get(selectedTicker) ?? null : null
  const selectedStar = selectedTicker !== null
    ? stars.find((s) => s.ticker === selectedTicker) ?? null : null
  const morphTarget = mode === 'measured' ? 1 : 0

  const handleSelect = useCallback((ticker: string) => setSelectedTicker(ticker), [])
  const handleDeselect = useCallback(() => setSelectedTicker(null), [])
  const handleToggleMode = useCallback(
    () => setMode((m) => (m === 'designed' ? 'measured' : 'designed')), [],
  )
  const handleSpeed = useCallback((fps: number) => setSpeedFps(fps), [])
  const handleScrub = useCallback((playhead: number) => {
    playheadRef.current = playhead
    setPlaying(false)
  }, [])
  const handleJump = useCallback((frameIndex: number) => {
    playheadRef.current = frameIndex
    setPlaying(false)
  }, [])
  const handlePlayToggle = useCallback(() => {
    setPlaying((p) => {
      const next = !p
      // Pressing play at the end restarts from the beginning.
      if (next && playheadRef.current >= lastFrame - 1e-3) playheadRef.current = 0
      return next
    })
  }, [lastFrame])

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedTicker(null) }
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
          stars={stars}
          selectedTicker={selectedTicker}
          onSelect={handleSelect}
          renderedPositions={renderedPositions}
        />
        <ConstellationEdges
          frames={frames}
          playheadRef={playheadRef}
          renderedPositions={renderedPositions}
          selectedIndex={selectedIndex}
          selectedColor={selectedStar?.color ?? null}
        />

        <MorphDriver morphRef={morphRef} target={morphTarget} />
        <ReplayDriver
          frames={frames}
          playheadRef={playheadRef}
          morphRef={morphRef}
          designedFlat={designedFlat}
          renderedPositions={renderedPositions}
          playing={playing}
          speed={speedFps}
          loop
        />

        <InteractionListener onStart={handleInteractionStart} onEnd={handleInteractionEnd} />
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
          selectedIndex={selectedIndex}
          renderedPositions={renderedPositions}
        />

        <EffectComposer>
          <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} intensity={0.8} height={300} />
        </EffectComposer>
      </Canvas>

      <ModeToggle mode={mode} onToggle={handleToggleMode} />
      <ReplayReadout
        frames={frames}
        playheadRef={playheadRef}
        assets={nStars}
        selected={
          selectedStar
            ? {
                ticker: selectedStar.ticker,
                name: selectedStar.name,
                sector: selectedStar.sector,
                marketCapTier: selectedStar.marketCapTier,
                index: selectedStar.index,
              }
            : null
        }
      />
      <ReplayTimeline
        frames={frames}
        bookmarks={series.bookmarks}
        playheadRef={playheadRef}
        playing={playing}
        speedFps={speedFps}
        onPlayToggle={handlePlayToggle}
        onSpeedChange={handleSpeed}
        onScrub={handleScrub}
        onJump={handleJump}
      />
    </div>
  )
}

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
import { CLICK_MOVEMENT_THRESHOLD_PX } from '../../utils/interaction'

const CAMERA_POSITION: [number, number, number] = [0, 28, 105]
const CAMERA_FOV = 65
const RESUME_DELAY_MS = 2000

// ─── InteractionListener ─────────────────────────────────────────────────────
// Tracks pointer gestures on the WebGL canvas: classifies drag vs click
// (so orbiting never changes selection), pauses auto-rotate, and cancels an
// in-progress overview return the moment the user grabs the camera.
interface ListenerProps {
  onStart: () => void
  onEnd: () => void
  dragRef: React.MutableRefObject<boolean>
  returningRef: React.MutableRefObject<boolean>
}

function InteractionListener({ onStart, onEnd, dragRef, returningRef }: ListenerProps) {
  const { gl } = useThree()
  const down = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const el = gl.domElement
    const onDown = (e: PointerEvent) => {
      down.current = { x: e.clientX, y: e.clientY }
      dragRef.current = false
      returningRef.current = false // user is taking the camera
      onStart()
    }
    const onMove = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > CLICK_MOVEMENT_THRESHOLD_PX) {
        dragRef.current = true
      }
    }
    // dragRef is intentionally NOT reset on up — click/onPointerMissed read it
    // during pointerup; it resets on the next pointerdown.
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onEnd)
    el.addEventListener('pointerleave', onEnd)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onEnd)
      el.removeEventListener('pointerleave', onEnd)
    }
  }, [gl.domElement, onStart, onEnd, dragRef, returningRef])

  return null
}

// ─── GalaxyScene ─────────────────────────────────────────────────────────────

export default function GalaxyScene() {
  const series = useMemo(() => loadCanonicalSeries(), [])
  const { stars, designedFlat } = useMemo(() => buildSeriesGalaxy(series), [series])
  const frames = series.frames
  const nStars = stars.length
  const lastFrame = frames.length - 1

  const indexOfTicker = useMemo(() => new Map(stars.map((s) => [s.ticker, s.index])), [stars])

  // Median per-frame displacement drives adaptive playback.
  const referenceDisplacement = useMemo(() => {
    const d = frames.map((f) => f.summary.alignment_error).sort((a, b) => a - b)
    return d[Math.floor(d.length / 2)] || 0.1
  }, [frames])

  // Shared, stable render state.
  const renderedPositions = useMemo(() => {
    const buf = new Float32Array(nStars * 3)
    const last = frames[lastFrame].positions
    for (let k = 0; k < nStars; k++) {
      buf[k * 3] = last[k][0]; buf[k * 3 + 1] = last[k][1]; buf[k * 3 + 2] = last[k][2]
    }
    return buf
  }, [nStars, frames, lastFrame])
  const neighbourFlags = useMemo(() => new Uint8Array(nStars), [nStars])
  const playheadRef = useRef(lastFrame)
  const morphRef = useRef(1)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragRef = useRef(false)
  const returningRef = useRef(false)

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

  const enterOverview = useCallback(() => {
    setSelectedTicker(null)
    returningRef.current = true // ease camera back to the overview
  }, [])

  // Click a star: select it, or toggle back to overview if it's already selected.
  const handleSelect = useCallback((ticker: string) => {
    setSelectedTicker((prev) => {
      if (prev === ticker) {
        returningRef.current = true
        return null
      }
      returningRef.current = false
      return ticker
    })
  }, [])

  // Empty-space click: overview — but ignore if it was an orbit drag.
  const handlePointerMissed = useCallback(() => {
    if (dragRef.current) return
    enterOverview()
  }, [enterOverview])

  const handleToggleMode = useCallback(
    () => setMode((m) => (m === 'designed' ? 'measured' : 'designed')), [],
  )
  const handleSpeed = useCallback((fps: number) => setSpeedFps(fps), [])
  const handleScrub = useCallback((playhead: number) => {
    playheadRef.current = playhead
    setPlaying(false)
  }, [])
  const handleJump = useCallback((frameIndex: number) => {
    playheadRef.current = frameIndex // instant, snappy navigation
    setPlaying(false)
  }, [])
  const handlePlayToggle = useCallback(() => {
    setPlaying((p) => {
      const next = !p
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

  // Escape → overview (works during replay; blur any focused control).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        enterOverview()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enterOverview])

  // The replay is the motion — auto-rotate only in an idle, unfocused overview.
  const autoRotateActive = autoRotate && !playing && selectedTicker === null

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        camera={{ position: CAMERA_POSITION, fov: CAMERA_FOV, near: 0.1, far: 2000 }}
        gl={{ antialias: true }}
        onPointerMissed={handlePointerMissed}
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
          neighbourFlags={neighbourFlags}
          dragRef={dragRef}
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
          referenceDisplacement={referenceDisplacement}
          loop
        />

        <InteractionListener
          onStart={handleInteractionStart}
          onEnd={handleInteractionEnd}
          dragRef={dragRef}
          returningRef={returningRef}
        />
        <OrbitControls
          ref={controlsRef}
          autoRotate={autoRotateActive}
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
          neighbourFlags={neighbourFlags}
          returningRef={returningRef}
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
        tickers={series.universe.tickers}
        names={series.universe.names}
        neighbourFlags={neighbourFlags}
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

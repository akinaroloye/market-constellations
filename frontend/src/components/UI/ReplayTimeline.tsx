import { useEffect, useMemo, useRef } from 'react'
import type { SeriesFrame, Bookmark } from '../../types/series'
import { nearestFrameIndex } from '../../utils/replay'

// Playback speeds in frames/second (weekly frames). ~6 fps ≈ 1.5 months/s.
export const SPEED_PRESETS: { label: string; fps: number }[] = [
  { label: '0.5×', fps: 3 },
  { label: '1×', fps: 6 },
  { label: '2×', fps: 12 },
  { label: '4×', fps: 24 },
]

interface Props {
  frames: SeriesFrame[]
  bookmarks: Bookmark[]
  playheadRef: React.MutableRefObject<number>
  playing: boolean
  speedFps: number
  onPlayToggle: () => void
  onSpeedChange: (fps: number) => void
  onScrub: (playhead: number) => void // sets playhead + pauses
  onJump: (frameIndex: number) => void
}

// Bottom-center overlay. The thumb and date label are updated imperatively
// from playheadRef via rAF — the timeline never re-renders during playback.
export default function ReplayTimeline({
  frames, bookmarks, playheadRef, playing, speedFps,
  onPlayToggle, onSpeedChange, onScrub, onJump,
}: Props) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const fillRef = useRef<HTMLDivElement | null>(null)
  const thumbRef = useRef<HTMLDivElement | null>(null)
  const dateRef = useRef<HTMLSpanElement | null>(null)
  const draggingRef = useRef(false)
  const maxIndex = frames.length - 1

  // Year ticks for temporal anchoring: first frame of each calendar year.
  const yearTicks = useMemo(() => {
    const ticks: { year: string; pct: number }[] = []
    let lastYear = ''
    frames.forEach((f, idx) => {
      const year = f.window_end.slice(0, 4)
      if (year !== lastYear) {
        lastYear = year
        ticks.push({ year, pct: maxIndex > 0 ? (idx / maxIndex) * 100 : 0 })
      }
    })
    return ticks
  }, [frames, maxIndex])

  // Imperative render loop for the moving parts.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const pct = maxIndex > 0 ? (playheadRef.current / maxIndex) * 100 : 0
      if (fillRef.current) fillRef.current.style.width = `${pct}%`
      if (thumbRef.current) thumbRef.current.style.left = `${pct}%`
      if (dateRef.current) {
        dateRef.current.textContent =
          frames[nearestFrameIndex(playheadRef.current, frames.length)].window_end
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frames, playheadRef, maxIndex])

  const playheadFromEvent = (clientX: number): number => {
    const track = trackRef.current
    if (!track) return 0
    const rect = track.getBoundingClientRect()
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return frac * maxIndex
  }

  const beginScrub = (e: React.PointerEvent) => {
    draggingRef.current = true
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    onScrub(playheadFromEvent(e.clientX))
  }
  const moveScrub = (e: React.PointerEvent) => {
    if (draggingRef.current) onScrub(playheadFromEvent(e.clientX))
  }
  const endScrub = () => { draggingRef.current = false }

  return (
    <div
      style={{
        position: 'absolute', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)',
        width: 'min(720px, 80vw)', fontFamily: "'Courier New', monospace",
        color: '#cfe0f5', userSelect: 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>
        <button
          onClick={onPlayToggle}
          style={{
            background: 'transparent', border: '1px solid #2a3550', borderRadius: 4,
            color: '#cfe0f5', fontFamily: 'inherit', fontSize: 12, padding: '4px 12px',
            cursor: 'pointer', width: 64,
          }}
        >
          {playing ? '❚❚ PAUSE' : '▶ PLAY'}
        </button>

        <span ref={dateRef} style={{ fontSize: 13, letterSpacing: 1, minWidth: 96 }}>
          {frames[0].window_end}
        </span>

        <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
          {SPEED_PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => onSpeedChange(p.fps)}
              style={{
                background: p.fps === speedFps ? '#cfe0f5' : 'transparent',
                color: p.fps === speedFps ? '#0a0e16' : '#8aa0c0',
                border: '1px solid #2a3550', borderRadius: 4, fontFamily: 'inherit',
                fontSize: 11, padding: '3px 8px', cursor: 'pointer',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={trackRef}
        onPointerDown={beginScrub}
        onPointerMove={moveScrub}
        onPointerUp={endScrub}
        style={{
          position: 'relative', height: 6, borderRadius: 3,
          background: '#1a2233', cursor: 'pointer',
        }}
      >
        <div
          ref={fillRef}
          style={{
            position: 'absolute', left: 0, top: 0, height: '100%',
            background: 'linear-gradient(90deg,#3a4a6a,#9fd0ff)', borderRadius: 3,
            pointerEvents: 'none',
          }}
        />
        <div
          ref={thumbRef}
          style={{
            position: 'absolute', top: '50%', width: 12, height: 12, borderRadius: '50%',
            background: '#eaf2ff', transform: 'translate(-50%,-50%)', pointerEvents: 'none',
            boxShadow: '0 0 8px rgba(159,208,255,0.8)',
          }}
        />
        {yearTicks.map((tick) => (
          <div key={tick.year} style={{ position: 'absolute', left: `${tick.pct}%`, top: 0 }}>
            <div style={{
              position: 'absolute', top: 0, width: 1, height: 6,
              background: '#3a4a6a', pointerEvents: 'none',
            }} />
            <span style={{
              position: 'absolute', top: 10, fontSize: 9, color: '#5b6b85',
              transform: 'translateX(-50%)', pointerEvents: 'none',
            }}>
              {tick.year}
            </span>
          </div>
        ))}
        {bookmarks.map((b) => {
          const idx = frames.findIndex((f) => f.window_end >= b.date)
          const at = idx < 0 ? maxIndex : idx
          const pct = maxIndex > 0 ? (at / maxIndex) * 100 : 0
          return (
            <div
              key={b.id}
              title={`${b.label} — ${b.description}`}
              onPointerDown={(e) => { e.stopPropagation(); onJump(at) }}
              style={{
                position: 'absolute', top: -6, left: `${pct}%`, width: 2, height: 18,
                background: '#ffca7a', transform: 'translateX(-50%)', cursor: 'pointer',
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

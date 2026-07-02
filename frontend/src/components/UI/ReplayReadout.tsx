import { useEffect, useRef, useState } from 'react'
import type { Sector, MarketCapTier, NodeRole } from '../../types/market'
import type { SeriesFrame } from '../../types/series'
import { frameBracket, nearestFrameIndex, interpolateSummary } from '../../utils/replay'
import { neighboursOf } from '../../utils/interaction'
import type { Neighbour } from '../../utils/interaction'
import LiveMetricsPanel from './LiveMetricsPanel'
import type { LiveMetrics } from './LiveMetricsPanel'
import StockInfo from './StockInfo'

export interface SelectedIdentity {
  ticker: string
  name: string
  sector: Sector
  marketCapTier: MarketCapTier
  index: number
}

interface Props {
  frames: SeriesFrame[]
  playheadRef: React.MutableRefObject<number>
  assets: number
  selected: SelectedIdentity | null
  tickers: string[]
  names: string[]
  // Shared buffer (1 = 1-hop neighbour of the selection at the current
  // frame); written here, read by Star (pulse/shrink) and CameraRig (framing).
  neighbourFlags: Uint8Array
}

const THROTTLE_MS = 125 // ~8 Hz

// DOM-only overlay. Samples the playhead a few times a second → live metrics,
// the selected stock's structural role, its neighbour list, and the shared
// neighbour-flag buffer. Kept OUT of the Canvas subtree so nothing here
// re-renders 3D.
export default function ReplayReadout({
  frames, playheadRef, assets, selected, tickers, names, neighbourFlags,
}: Props) {
  const [metrics, setMetrics] = useState<LiveMetrics>(() => {
    const f = frames[frames.length - 1].summary
    return {
      date: frames[frames.length - 1].window_end,
      assets,
      meanCorrelation: f.mean_pairwise_correlation,
      stress: f.embedding_stress_1,
      shrinkageAlpha: f.shrinkage_alpha,
    }
  })
  const [frameIndex, setFrameIndex] = useState(frames.length - 1)
  const [neighbours, setNeighbours] = useState<Neighbour[]>([])
  const lastKey = useRef('')

  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      if (now - last >= THROTTLE_MS) {
        last = now
        const n = frames.length
        const { i, j, t } = frameBracket(playheadRef.current, n)
        const s = interpolateSummary(frames[i].summary, frames[j].summary, t)
        const fi = nearestFrameIndex(playheadRef.current, n)
        setMetrics({
          date: frames[fi].window_end,
          assets,
          meanCorrelation: s.meanCorrelation,
          stress: s.stress,
          shrinkageAlpha: s.shrinkageAlpha,
        })
        setFrameIndex(fi)

        // Recompute neighbours + flags only when selection or frame changes.
        const key = `${selected?.index ?? -1}:${fi}`
        if (key !== lastKey.current) {
          lastKey.current = key
          neighbourFlags.fill(0)
          if (selected) {
            const nb = neighboursOf(frames[fi], selected.index, tickers, names)
            for (const x of nb) neighbourFlags[x.index] = 1
            setNeighbours(nb)
          } else {
            setNeighbours([])
          }
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frames, playheadRef, assets, selected, tickers, names, neighbourFlags])

  const role: NodeRole | null = selected ? frames[frameIndex].role[selected.index] : null
  const degree = selected ? frames[frameIndex].degree[selected.index] : 0

  return (
    <>
      <LiveMetricsPanel metrics={metrics} />
      <StockInfo
        stock={
          selected && role !== null
            ? {
                ticker: selected.ticker,
                name: selected.name,
                sector: selected.sector,
                marketCapTier: selected.marketCapTier,
                degree,
                role,
              }
            : null
        }
        neighbours={neighbours}
      />
    </>
  )
}

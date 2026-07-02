import { useEffect, useState } from 'react'
import type { Sector, MarketCapTier, NodeRole } from '../../types/market'
import type { SeriesFrame } from '../../types/series'
import { frameBracket, nearestFrameIndex, interpolateSummary } from '../../utils/replay'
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
}

const THROTTLE_MS = 125 // ~8 Hz — smooth enough for text, no per-frame renders

// DOM-only overlay. Samples the playhead a few times a second and renders
// the live metrics + the selected stock's structural role at the current
// window. Kept OUT of the Canvas subtree so replay never re-renders 3D.
export default function ReplayReadout({ frames, playheadRef, assets, selected }: Props) {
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

  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      if (now - last >= THROTTLE_MS) {
        last = now
        const { i, j, t } = frameBracket(playheadRef.current, frames.length)
        const s = interpolateSummary(frames[i].summary, frames[j].summary, t)
        setMetrics({
          date: frames[nearestFrameIndex(playheadRef.current, frames.length)].window_end,
          assets,
          meanCorrelation: s.meanCorrelation,
          stress: s.stress,
          shrinkageAlpha: s.shrinkageAlpha,
        })
        setFrameIndex(nearestFrameIndex(playheadRef.current, frames.length))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frames, playheadRef, assets])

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
      />
    </>
  )
}

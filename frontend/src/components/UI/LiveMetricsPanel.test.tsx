import { render, screen } from '@testing-library/react'
import LiveMetricsPanel, { formatLiveMetrics } from './LiveMetricsPanel'
import type { LiveMetrics } from './LiveMetricsPanel'

const metrics: LiveMetrics = {
  date: '2020-03-20',
  assets: 52,
  meanCorrelation: 0.42,
  stress: 0.271,
  shrinkageAlpha: 0.183,
}

describe('formatLiveMetrics', () => {
  it('formats all five rows from live values', () => {
    const byLabel = Object.fromEntries(formatLiveMetrics(metrics).map((r) => [r.label, r.value]))
    expect(byLabel['WINDOW']).toBe('2020-03-20')
    expect(byLabel['ASSETS']).toBe('52')
    expect(byLabel['⟨ρ⟩']).toBe('+0.420')
    expect(byLabel['STRESS']).toBe('0.271')
    expect(byLabel['α']).toBe('0.183')
  })

  it('signs a negative mean correlation', () => {
    const rows = formatLiveMetrics({ ...metrics, meanCorrelation: -0.03 })
    expect(rows.find((r) => r.label === '⟨ρ⟩')?.value).toBe('-0.030')
  })
})

describe('LiveMetricsPanel', () => {
  it('renders the live values', () => {
    render(<LiveMetricsPanel metrics={metrics} />)
    expect(screen.getByText('2020-03-20')).toBeInTheDocument()
    expect(screen.getByText('+0.420')).toBeInTheDocument()
  })
})

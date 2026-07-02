import { render } from '@testing-library/react'
import StockInfo, { describeStructure } from './StockInfo'
import type { StockDefinition, NodeRole } from '../../types/market'

type SelectedStock = StockDefinition & { degree: number; role: NodeRole }

const MOCK_STAR: SelectedStock = {
  ticker: 'AAPL',
  name: 'Apple Inc.',
  sector: 'technology',
  marketCapTier: 'large',
  degree: 3,
  role: 'normal',
}

describe('StockInfo', () => {
  it('renders ticker and company name when a stock is provided', () => {
    const { container } = render(<StockInfo stock={MOCK_STAR} />)
    expect(container).toHaveTextContent('AAPL')
    expect(container).toHaveTextContent('Apple Inc.')
  })

  it('renders sector and market-cap tier when a stock is provided', () => {
    const { container } = render(<StockInfo stock={MOCK_STAR} />)
    expect(container).toHaveTextContent('technology')
    expect(container).toHaveTextContent('Large Cap')
  })

  it('maps all three market-cap tiers to readable labels', () => {
    const tiers = ['large', 'mid', 'small'] as const
    const labels = ['Large Cap', 'Mid Cap', 'Small Cap']
    tiers.forEach((tier, i) => {
      const star: SelectedStock = { ...MOCK_STAR, marketCapTier: tier }
      const { container } = render(<StockInfo stock={star} />)
      expect(container).toHaveTextContent(labels[i])
    })
  })

  it('is hidden (opacity 0) when stock is null', () => {
    const { container } = render(<StockInfo stock={null} />)
    expect((container.firstChild as HTMLElement).style.opacity).toBe('0')
  })

  it('is visible (opacity 1) when stock is provided', () => {
    const { container } = render(<StockInfo stock={MOCK_STAR} />)
    expect((container.firstChild as HTMLElement).style.opacity).toBe('1')
  })

  it('renders empty content without throwing when stock is null', () => {
    expect(() => render(<StockInfo stock={null} />)).not.toThrow()
  })

  it('shows the structural label and connection count for a hub', () => {
    const hub: SelectedStock = { ...MOCK_STAR, ticker: 'HD', role: 'hub', degree: 7 }
    const { container } = render(<StockInfo stock={hub} />)
    expect(container).toHaveTextContent('Structural hub')
    expect(container).toHaveTextContent('7 MST connections')
  })

  it('shows a bridge label', () => {
    const bridge: SelectedStock = { ...MOCK_STAR, ticker: 'AMD', role: 'bridge', degree: 4 }
    const { container } = render(<StockInfo stock={bridge} />)
    expect(container).toHaveTextContent('Bridge node')
    expect(container).toHaveTextContent('4 MST connections')
  })

  it('lists connected neighbours with correlation when provided', () => {
    const neighbours = [
      { index: 1, ticker: 'MSFT', name: 'Microsoft', rho: 0.61 },
      { index: 2, ticker: 'NVDA', name: 'Nvidia', rho: 0.58 },
    ]
    const { container } = render(<StockInfo stock={MOCK_STAR} neighbours={neighbours} />)
    expect(container).toHaveTextContent('CONNECTED')
    expect(container).toHaveTextContent('Microsoft')
    expect(container).toHaveTextContent('Nvidia')
    expect(container).toHaveTextContent('ρ +0.61')
  })

  it('omits the connected section when there are no neighbours', () => {
    const { container } = render(<StockInfo stock={MOCK_STAR} neighbours={[]} />)
    expect(container).not.toHaveTextContent('CONNECTED')
  })
})

describe('describeStructure', () => {
  it('labels each role correctly', () => {
    expect(describeStructure('hub', 7).label).toBe('Structural hub')
    expect(describeStructure('bridge', 4).label).toBe('Bridge node')
    expect(describeStructure('peripheral', 1).label).toBe('Peripheral node')
    expect(describeStructure('normal', 3).label).toBeNull()
  })

  it('pluralizes the connection count', () => {
    expect(describeStructure('peripheral', 1).connections).toBe('1 MST connection')
    expect(describeStructure('hub', 5).connections).toBe('5 MST connections')
  })
})

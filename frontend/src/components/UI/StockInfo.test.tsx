import { render } from '@testing-library/react'
import StockInfo from './StockInfo'
import type { StockStar } from '../../types/market'

const MOCK_STAR: StockStar = {
  ticker: 'AAPL',
  name: 'Apple Inc.',
  sector: 'technology',
  marketCapTier: 'large',
  position: { x: 0, y: 0, z: 0 },
  color: '#4fc3f7',
  radius: 0.6,
  phaseOffset: 0,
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
      const star: StockStar = { ...MOCK_STAR, marketCapTier: tier }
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
})

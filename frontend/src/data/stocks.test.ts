import { STOCKS } from './stocks'
import type { Sector, MarketCapTier } from '../types/market'

const VALID_SECTORS: Sector[] = ['technology', 'finance', 'healthcare', 'energy', 'consumer']
const VALID_TIERS: MarketCapTier[] = ['large', 'mid', 'small']

describe('STOCKS data integrity', () => {
  it('contains exactly 50 stocks', () => {
    expect(STOCKS).toHaveLength(50)
  })

  it('has no duplicate tickers', () => {
    const tickers = STOCKS.map(s => s.ticker)
    const unique = new Set(tickers)
    expect(unique.size).toBe(50)
  })

  it('every stock has all required fields populated', () => {
    for (const stock of STOCKS) {
      expect(stock.ticker.length).toBeGreaterThan(0)
      expect(stock.name.length).toBeGreaterThan(0)
      expect(VALID_SECTORS).toContain(stock.sector)
      expect(VALID_TIERS).toContain(stock.marketCapTier)
    }
  })

  it('contains exactly 10 stocks per sector', () => {
    for (const sector of VALID_SECTORS) {
      const count = STOCKS.filter(s => s.sector === sector).length
      expect(count).toBe(10)
    }
  })

  it('all tickers are uppercase strings of 1–5 characters', () => {
    for (const stock of STOCKS) {
      expect(stock.ticker).toMatch(/^[A-Z]{1,5}$/)
    }
  })
})

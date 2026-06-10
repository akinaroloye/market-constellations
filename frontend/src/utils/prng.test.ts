import { mulberry32 } from './prng'

describe('mulberry32', () => {
  it('produces values in [0, 1)', () => {
    const rng = mulberry32(42)
    for (let i = 0; i < 1000; i++) {
      const v = rng()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('is deterministic — same seed produces the same sequence', () => {
    const rng1 = mulberry32(12345)
    const rng2 = mulberry32(12345)
    for (let i = 0; i < 50; i++) {
      expect(rng1()).toBe(rng2())
    }
  })

  it('different seeds produce different sequences', () => {
    const seq = (seed: number) =>
      Array.from({ length: 10 }, () => mulberry32(seed)())
    expect(seq(1)).not.toEqual(seq(2))
    expect(seq(0)).not.toEqual(seq(4294967295))
  })

  it('consecutive calls return distinct values', () => {
    const rng = mulberry32(99)
    let prev = rng()
    for (let i = 0; i < 200; i++) {
      const curr = rng()
      expect(curr).not.toBe(prev)
      prev = curr
    }
  })

  it('approximates a uniform distribution (mean ≈ 0.5)', () => {
    const rng = mulberry32(777)
    let sum = 0
    const N = 10_000
    for (let i = 0; i < N; i++) sum += rng()
    const mean = sum / N
    expect(mean).toBeGreaterThan(0.48)
    expect(mean).toBeLessThan(0.52)
  })

  it('seed 0 does not produce a degenerate all-zero sequence', () => {
    const rng = mulberry32(0)
    const values = Array.from({ length: 20 }, () => rng())
    expect(values.every(v => v === 0)).toBe(false)
  })

  it('large seed values are handled without overflow', () => {
    const rng = mulberry32(4294967295)
    for (let i = 0; i < 100; i++) {
      const v = rng()
      expect(isFinite(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

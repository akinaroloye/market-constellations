export type RNG = () => number

/**
 * Mulberry32 — fast, seedable 32-bit PRNG.
 * Returns a function that produces floats in [0, 1).
 * Identical seeds produce identical sequences (deterministic).
 */
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0
  return function (): number {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

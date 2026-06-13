import { morphStep, lerpPosition } from './morph'

describe('morphStep', () => {
  it('moves toward the target', () => {
    const next = morphStep(0, 1, 1 / 60)
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(1)
  })

  it('never overshoots the target', () => {
    let v = 0
    for (let i = 0; i < 10_000; i++) v = morphStep(v, 1, 1 / 60)
    expect(v).toBeLessThanOrEqual(1)
  })

  it('converges to the target after enough steps', () => {
    let v = 0
    for (let i = 0; i < 1000; i++) v = morphStep(v, 1, 1 / 60)
    expect(v).toBe(1)
  })

  it('converges back to zero (reverse toggle)', () => {
    let v = 1
    for (let i = 0; i < 1000; i++) v = morphStep(v, 0, 1 / 60)
    expect(v).toBe(0)
  })

  it('snaps exactly when within epsilon', () => {
    expect(morphStep(0.9999, 1, 1 / 60)).toBe(1)
    expect(morphStep(0.0001, 0, 1 / 60)).toBe(0)
  })

  it('stays clamped to [0, 1] even with a large dt', () => {
    expect(morphStep(0, 1, 100)).toBeLessThanOrEqual(1)
    expect(morphStep(1, 0, 100)).toBeGreaterThanOrEqual(0)
  })

  it('is monotonic toward the target', () => {
    let v = 0
    let prev = -1
    for (let i = 0; i < 50; i++) {
      v = morphStep(v, 1, 1 / 60)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
})

describe('lerpPosition', () => {
  const designed = { x: 0, y: 0, z: 0 }
  const measured = { x: 10, y: -20, z: 4 }

  it('returns the designed position at t=0', () => {
    expect(lerpPosition(designed, measured, 0)).toEqual(designed)
  })

  it('returns the measured position at t=1', () => {
    expect(lerpPosition(designed, measured, 1)).toEqual(measured)
  })

  it('returns the midpoint at t=0.5', () => {
    expect(lerpPosition(designed, measured, 0.5)).toEqual({ x: 5, y: -10, z: 2 })
  })
})

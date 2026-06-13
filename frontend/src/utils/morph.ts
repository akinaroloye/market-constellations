import type { StarPosition } from '../types/market'

// Damping rate for the Designed↔Measured morph. ~3 gives a deliberate
// ~1.5s ease that reads as cinematic, not instantaneous.
export const MORPH_LAMBDA = 3

// Below this distance from the target, snap exactly — exponential
// damping is asymptotic and would otherwise never reach 0 or 1.
const SNAP_EPSILON = 0.001

// Frame-rate-independent exponential damping toward `target`, clamped to
// [0,1]. Pure and deterministic given (current, target, dt).
export function morphStep(
  current: number,
  target: number,
  dt: number,
  lambda: number = MORPH_LAMBDA,
): number {
  if (Math.abs(target - current) < SNAP_EPSILON) return target
  const blend = 1 - Math.exp(-lambda * dt)
  const next = current + (target - current) * blend
  return Math.min(1, Math.max(0, next))
}

// Linear interpolation between the designed and measured positions.
// t=0 → designed, t=1 → measured.
export function lerpPosition(
  designed: StarPosition,
  measured: StarPosition,
  t: number,
): StarPosition {
  return {
    x: designed.x + (measured.x - designed.x) * t,
    y: designed.y + (measured.y - designed.y) * t,
    z: designed.z + (measured.z - designed.z) * t,
  }
}

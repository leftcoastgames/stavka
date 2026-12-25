/**
 * Stateless hash RNG (A10). There is no RNG object and no mutable seed: every draw
 * is a pure function of (seed, clock, entityId, salt). Replaying the same inputs
 * reproduces the same stream without storing anything, and the draw order between
 * entities cannot matter.
 *
 * Only 32-bit integer operations are used (Math.imul, >>>, ^) so results are exact
 * and identical on every platform.
 */
import { idiv } from './int.ts';

export const SALT = { spot: 1, hit: 2, outcome: 3, rosterGen: 4, moraleRout: 5, moraleLow: 6, moraleHigh: 7 } as const;

export type Salt = (typeof SALT)[keyof typeof SALT] | number;

/** MurmurHash3 32-bit finalizer: full avalanche. */
function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash four 32-bit words into one 32-bit word. */
export function hash32(a: number, b: number, c: number, d: number): number {
  let h = fmix32(a | 0) ^ 0x9e3779b9;
  h = fmix32(h ^ (b | 0));
  h = fmix32(h ^ (c | 0));
  h = fmix32(h ^ (d | 0));
  return h >>> 0;
}

/** Uniform integer in [0, 2^32). */
export function rngU32(seed: number, clock: number, entityId: number, salt: Salt): number {
  return hash32(seed, clock, entityId, salt);
}

/** Uniform integer in [0, 10^6), i.e. a fixed-point fraction with 6 decimals.
 *  u * 10^6 < 2^53, so the product is exact. */
export function rngX1E6(seed: number, clock: number, entityId: number, salt: Salt): number {
  const u = rngU32(seed, clock, entityId, salt);
  const p = u * 1_000_000;
  return idiv(p, 4294967296);
}

/** Uniform integer in [0, n). */
export function rngBelow(n: number, seed: number, clock: number, entityId: number, salt: Salt): number {
  return rngX1E6(seed, clock, entityId, salt) % n;
}

/** Bernoulli draw with probability p given in fixed point (X1E6). */
export function drawX1E6(pX1E6: number, seed: number, clock: number, entityId: number, salt: Salt): boolean {
  return rngX1E6(seed, clock, entityId, salt) < pX1E6;
}

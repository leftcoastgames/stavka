/**
 * Integer fixed-point arithmetic (A10). Every non-integer quantity in the world
 * is an integer scaled by FX; this module is the only place the simulation
 * divides.
 *
 * `idiv` truncates toward zero and is exact: the remainder is removed first, so
 * the quotient that follows is an integer and no floating-point rounding can
 * touch it. Division by zero is a programming error and throws.
 */
export const FX = 1_000_000;

/** Exact integer division (truncating). */
export function idiv(a: number, b: number): number {
  if (b === 0) throw new Error('idiv by zero');
  return (a - (a % b)) / b;
}

/** Divide by the fixed-point scale. */
export function fxDiv(x: number): number {
  return (x - (x % FX)) / FX;
}

/** Ceiling division: the smallest multiple of b at or above a (a >= 0, b > 0). */
export function ceilDiv(a: number, b: number): number {
  if (b <= 0) throw new Error('ceilDiv of non-positive divisor');
  return idiv(a + b - 1, b);
}

/**
 * Integer fixed-point helpers (A10): `idiv` truncates exactly and never returns a
 * fraction, division by zero throws instead of producing Infinity, and `fxDiv`
 * drops the fixed-point scale.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FX, idiv, fxDiv } from '../src/core/int.ts';

describe('integer fixed-point helpers', () => {
  it('idiv truncates exactly and never returns a fraction', () => {
    for (const [a, b] of [
      [7, 2],
      [4000000 * 60, 3600],
      [21704, 10],
      [0, 7],
      [1094 * 110, 3],
    ]) {
      const q = idiv(a, b);
      assert.ok(Number.isInteger(q), `${a}/${b} = ${q} is not an integer`);
      assert.equal(q, Math.floor(a / b));
      assert.ok(a - q * b >= 0 && a - q * b < b, 'remainder in range');
    }
    // a quotient whose float form is exact must not drift
    assert.equal(idiv(1380000, 1000), 1380);
    assert.equal(idiv(4000000 * 60 * 950000, 100 * FX), 2280000); // 4 km/h, 60 % terrain, 95 % labour quality
  });

  it('idiv by zero throws instead of producing Infinity', () => {
    assert.throws(() => idiv(5, 0));
  });

  it('fxDiv drops the fixed-point scale', () => {
    assert.equal(fxDiv(2170400000), 2170);
    assert.equal(fxDiv(999999), 0);
    assert.equal(fxDiv(FX), 1);
  });
});

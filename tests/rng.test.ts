/**
 * Stateless hash RNG (A10): every draw is a pure function of (seed, clock, entity,
 * salt) — the tests pin the 32-bit range, the purity, the X1E6 scaling, and the
 * sensitivity to every input.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SALT, drawX1E6, hash32, rngBelow, rngU32, rngX1E6 } from '../src/core/rng.ts';

describe('stateless RNG', () => {
  it('returns 32-bit unsigned integers', () => {
    for (let i = 0; i < 2000; i++) {
      const u = rngU32(421942, i, 7, SALT.hit);
      assert.ok(Number.isInteger(u) && u >= 0 && u < 4294967296);
      assert.equal(hash32(421942, i, 7, SALT.hit), u);
    }
  });

  it('is a pure function: same inputs, same output, in any order', () => {
    const forward: number[] = [];
    const backward: number[] = [];
    for (let i = 0; i < 500; i++) forward.push(rngX1E6(11, 600, i, SALT.hit));
    for (let i = 499; i >= 0; i--) backward[i] = rngX1E6(11, 600, i, SALT.hit);
    assert.deepEqual(forward, backward);
    // drawing soldier 3 does not depend on whether soldier 2 was drawn first
    assert.equal(rngX1E6(11, 600, 3, SALT.hit), rngX1E6(11, 600, 3, SALT.hit));
    void rngX1E6(11, 600, 2, SALT.hit);
    assert.equal(rngX1E6(11, 600, 3, SALT.hit), forward[3]);
  });

  it('gives X1E6 values in [0, 10^6) as integers', () => {
    for (let i = 0; i < 5000; i++) {
      const x = rngX1E6(5, i, i * 3, SALT.outcome);
      assert.ok(Number.isInteger(x) && x >= 0 && x < 1000000);
    }
  });

  it('changes with seed, clock, entity and salt', () => {
    const base = rngU32(1000, 500, 20, SALT.hit);
    assert.notEqual(rngU32(1001, 500, 20, SALT.hit), base);
    assert.notEqual(rngU32(1000, 501, 20, SALT.hit), base);
    assert.notEqual(rngU32(1000, 500, 21, SALT.hit), base);
    assert.notEqual(rngU32(1000, 500, 20, SALT.outcome), base);
    let same = 0;
    for (let i = 0; i < 1000; i++) if (rngU32(1000, 500 + i, 20, SALT.hit) === base) same++;
    assert.ok(same < 3, `clock barely matters: ${same} collisions in 1000`);
  });

  it('is uniform: mean and deciles of 100 000 draws', () => {
    const n = 100000;
    const bins = new Array<number>(10).fill(0);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = rngX1E6(77, i % 97, (i * 7) % 1009, SALT.hit);
      sum += x;
      bins[Math.floor(x / 100000)]++;
    }
    const mean = sum / n;
    assert.ok(Math.abs(mean - 500000) < 5000, `mean ${mean}`);
    for (const b of bins) assert.ok(Math.abs(b - n / 10) < n / 100, `bin ${b}`); // ±1 % absolute
  });

  it('Bernoulli draws hit at the stated probability', () => {
    for (const p of [0, 1, 250000, 500000, 999999, 1000000]) {
      let hits = 0;
      const n = 40000;
      for (let i = 0; i < n; i++) if (drawX1E6(p, 31415, 60, i, SALT.hit)) hits++;
      const rate = hits / n;
      if (p === 0) assert.equal(hits, 0);
      else if (p === 1000000) assert.equal(hits, n);
      else assert.ok(Math.abs(rate - p / 1e6) < 0.012, `p=${p}: observed ${rate}`);
    }
  });

  it('rngBelow stays inside [0, n)', () => {
    for (let i = 0; i < 3000; i++) {
      const n = 1 + (i % 37);
      const v = rngBelow(n, 8, i, i, SALT.outcome);
      assert.ok(v >= 0 && v < n);
    }
    assert.equal(rngBelow(1, 8, 1, 1, SALT.outcome), 0);
  });
});

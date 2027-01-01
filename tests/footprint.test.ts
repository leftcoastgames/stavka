/**
 * The analytic footprint (M1.1b): facing follows the leg, the rectangle is hex-aligned
 * with area proportional to bodies, the stamp is per-cell coverage permille that
 * conserves the rectangle's area, and the terrain integrals are coverage-weighted
 * means. M1.1c wired the scalars in; M1.1d adds the two shapes — the march
 column and the firing line — and the compression walk that deploys one into
 the other on contact.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorld,
  checksum,
  facingOfLeg,
  footprintColumnFrontageMm,
  footprintCoverage,
  footprintDepthMm,
  footprintLineFrontageMm,
  footprintFrontageMm,
  footprintShapeOf,
  grid,
  step,
  terrainUnderPermille,
} from '../src/core/index.ts';
import { cellOfMm, paintCell } from '../src/core/field.ts';
import type { World } from '../src/core/types.ts';
import { COMPANY, force, run, tinyScenario, toe } from './helpers.ts';

/** One company at the centre of an open 5 x 5 map. */
function company(facing: number, tickS = 60): World {
  const w = buildWorld(
    tinyScenario({
      rows: ['.....', '.....', '.....', '.....', '.....'],
      tickS,
      durationS: 3600,
      forces: [force('a', 12, COMPANY)],
    }),
  );
  w.elements[0].facing = facing;
  w.elements[0].compressionMm = footprintLineFrontageMm(110); // deployed: the stamp pins measure the line
  step(w);
  return w;
}

describe('facing (M1.1b: the front follows the leg)', () => {
  it('reads the neighbour direction of a leg, and -1 when the hexes are not adjacent', () => {
    const g = grid({ cols: 5, rows: 5 });
    assert.equal(facingOfLeg(g, 12, 13), 0, 'east');
    assert.equal(facingOfLeg(g, 12, 11), 1, 'west');
    assert.equal(facingOfLeg(g, 6, 2), 2, 'north-east from an odd row');
    assert.equal(facingOfLeg(g, 6, 1), 3, 'north-west from an odd row');
    assert.equal(facingOfLeg(g, 12, 6), 3, 'north-west from an even row');
    assert.equal(facingOfLeg(g, 0, 5), 4, 'south-east from the corner');
    assert.equal(facingOfLeg(g, 5, 10), 5, 'south-west from an odd row');
    assert.equal(facingOfLeg(g, 0, 24), -1, 'two hexes away is no direction');
  });

  it('marching sets the facing from the leg; a hold keeps the last facing', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY)] }));
    const e = w.elements[0];
    assert.equal(e.facing, 0, 'a fresh element faces east');
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
    step(w);
    assert.equal(e.facing, 0, 'an eastward leg faces east');
    while (e.hex !== 3 && w.clock < 3600) step(w);
    step(w, [{ eid: 0, kind: 'hold', route: [] }]);
    const held = e.facing;
    step(w);
    step(w);
    assert.equal(e.facing, held, 'holding keeps the facing');
    step(w, [{ eid: 0, kind: 'move', route: [3, 2] }]);
    while (e.hex !== 2 && w.clock < 3600) step(w);
    assert.equal(e.facing, 1, 'a westward leg faces west');
  });
});

describe('footprint shapes (TUNE: area proportional to bodies)', () => {
  it('frontage is the bodies in line, capped; depth is the area over the frontage, floored', () => {
    assert.equal(footprintLineFrontageMm(110), 220000, '110 men at 2 m of front');
    assert.equal(footprintColumnFrontageMm(), 40000, 'the march blob walks 40 m abreast at this hex scale');
    assert.equal(footprintShapeOf(110, 0), 'march', 'no compression: column');
    assert.equal(footprintShapeOf(110, 220000), 'line', 'the compression walk done: line');
    assert.equal(footprintLineFrontageMm(220), 300000, '220 men hit the doctrinal maximum');
    assert.equal(footprintDepthMm(110, 220000), 20000, '4400 m² over 220 m of front is exactly 20 m');
    assert.equal(footprintDepthMm(220, 300000), 29333, '8800 m² over the capped front');
    assert.equal(footprintDepthMm(0, 0), 10000, 'no bodies, no division by zero');
  });

  it('area doubles when the bodies double (to the idiv slack of the two depth divisions)', () => {
    const a110 = footprintFrontageMm(110, 'line') * footprintDepthMm(110, footprintFrontageMm(110, 'line'));
    const a220 = footprintFrontageMm(220, 'line') * footprintDepthMm(220, footprintFrontageMm(220, 'line'));
    assert.ok(Math.abs(a220 - 2 * a110) <= 600000, `${a220} against ${2 * a110}`);
  });
});

describe('the stamp (per-cell coverage permille)', () => {
  it('an axis-aligned footprint clips exactly: per-cell permille match the rectangle arithmetic', () => {
    const w = company(0); // facing east: depth along x, frontage along y
    const e = w.elements[0];
    const f = w.field;
    const S = f.cellEdgeMm;
    const cov = footprintCoverage(w, e);
    const area = footprintFrontageMm(110, 'line') * footprintDepthMm(110, footprintFrontageMm(110, 'line'));
    const analytic = Math.floor((area * 1000) / (S * S));
    // conservation: per-cell floors lose at most one permille per touched cell
    let sum = 0;
    for (const s of cov) sum += s.permille;
    assert.ok(sum >= analytic - cov.length && sum <= analytic, `Σ coverage ${sum} against the analytic ${analytic}`);
    // every cell's permille equals the independently computed rectangle∩cell overlap
    const frontage = footprintFrontageMm(110, 'line');
    const depth = footprintDepthMm(110, frontage);
    for (const s of cov) {
      const [bx, by] = (() => {
        const c = s.cell % f.cols;
        const r = (s.cell - c) / f.cols;
        return [f.minX + c * S + Math.floor(S / 2), f.minY + r * S + Math.floor(S / 2)];
      })();
      const lox = Math.max(bx - Math.floor(S / 2), e.xmm - Math.floor(depth / 2));
      const hix = Math.min(bx + Math.floor(S / 2), e.xmm + Math.floor(depth / 2));
      const loy = Math.max(by - Math.floor(S / 2), e.ymm - Math.floor(frontage / 2));
      const hiy = Math.min(by + Math.floor(S / 2), e.ymm + Math.floor(frontage / 2));
      const expect = Math.max(0, hix - lox) * Math.max(0, hiy - loy);
      assert.equal(s.permille, Math.floor((expect * 1000) / (S * S)), `cell ${s.cell}`);
    }
    assert.ok(cov.length >= 2 && cov.length <= 8, `${cov.length} cells under a 20 m × 220 m rectangle (the centre may straddle a column)`);
  });

  it('a rotated footprint is deterministic and still conserves its area', () => {
    const w = company(2); // facing north-east: the rectangle sits on the NE axis
    const e = w.elements[0];
    const cov1 = footprintCoverage(w, e);
    const cov2 = footprintCoverage(w, e);
    assert.deepEqual(cov1, cov2, 'the stamp is deterministic');
    const f = w.field;
    const S = f.cellEdgeMm;
    const area = footprintFrontageMm(110, 'line') * footprintDepthMm(110, footprintFrontageMm(110, 'line'));
    const analytic = Math.floor((area * 1000) / (S * S));
    let sum = 0;
    for (const s of cov1) sum += s.permille;
    // corner rounding to the millimetre may move the area by about the perimeter
    assert.ok(sum >= analytic - 60 && sum <= analytic, `Σ coverage ${sum} against the analytic ${analytic}`);
    assert.ok(cov1.length >= 2 && cov1.length <= 6, `${cov1.length} cells under a rotated 220 m × 20 m rectangle`);
  });

  it('the same clock stamps the same coverage at 30, 60 and 120 s ticks', () => {
    const stamps = [30, 60, 120].map((tickS) => {
      const w = company(2, tickS);
      while (w.clock < 600) step(w);
      return footprintCoverage(w, w.elements[0]);
    });
    assert.deepEqual(stamps[0], stamps[1]);
    assert.deepEqual(stamps[1], stamps[2]);
  });
});

describe('terrain under the footprint (the integrals nothing consumes yet)', () => {
  it('over open ground the weighted mean is no protection at all', () => {
    const w = company(0);
    assert.equal(terrainUnderPermille(w, w.elements[0], (f, cell) => {
      void cell;
      void f;
      return 1000;
    }), 1000);
  });

  it('a forest the footprint stands in weights the mean by coverage', () => {
    const w = company(0);
    const e = w.elements[0];
    const cov = footprintCoverage(w, e);
    assert.ok(cov.length > 0, 'the stamp is not empty');
    for (const s of cov) paintCell(w.field, s.cell, { material: 'forest', weightPermille: 1000 });
    const expect = (() => {
      let sum = 0;
      let total = 0;
      for (const s of cov) {
        sum += s.permille * 1150;
        total += s.permille;
      }
      return Math.floor(sum / total);
    })();
    assert.equal(terrainUnderPermille(w, e, (f, cell) => {
      const c = cellOfMm(f, e.xmm, e.ymm);
      void c;
      return 1150;
    }), expect, 'all-forest coverage weights every cell the same');
  });
});

describe('facing is world state (the checksum sees it)', () => {
  it('two worlds differing only in facing hash differently', () => {
    const a = buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1)] }));
    const b = buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1)] }));
    b.elements[0].facing = 2;
    assert.notEqual(checksum(a), checksum(b), 'facing is world state');
    void run;
  });
});

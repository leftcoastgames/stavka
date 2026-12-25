/**
 * World construction: scenario validation, the structure-of-arrays roster (A11), carried
 * stocks (A7), and terrain and posture resistances (A4, A6) — the state the reducer reads
 * and the checksum covers.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Scenario } from '../src/core/types.ts';
import { PLAYER } from '../src/core/types.ts';
import { buildWorld, checksum, effectivenessX1E6, occupancyMasks, present, qualityX1E6, resistPermille, submitOrder, suppressionPct, validateScenario } from '../src/core/index.ts';
import { centerMm } from '../src/core/hex.ts';
import { FX, HEX_STEP_MM } from '../src/data/norms.ts';
import { COMPANY, force, tinyScenario } from './helpers.ts';
import { villageScenario } from '../src/scenarios/village.ts';

describe('scenario validation', () => {
  const base = (): Scenario => tinyScenario({ forces: [force('a', 0, COMPANY)] });

  it('accepts a valid scenario, including the demo', () => {
    assert.deepEqual(validateScenario(base()), []);
    assert.deepEqual(validateScenario(villageScenario()), []);
  });

  it('refuses what M0 does not model', () => {
    const agg = base();
    agg.aggregation = 10;
    assert.match(validateScenario(agg).join('\n'), /aggregation = 1 only/); // A11

    const wehrmacht = base();
    wehrmacht.forces.push(force('g', 4, COMPANY, 1, { directive: 'player' }));
    assert.match(validateScenario(wehrmacht).join('\n'), /Wehrmacht is not playable/);

    const legend = base();
    legend.map.rowsTerrain = ['..x', '...', '...'];
    assert.match(validateScenario(legend).join('\n'), /unknown legend 'x'/);

    const shape = base();
    shape.map.rowsTerrain = ['..', '...', '...'];
    assert.match(validateScenario(shape).join('\n'), /wrong number of columns/);

    const time = base();
    time.time.durationS = 3661;
    assert.match(validateScenario(time).join('\n'), /whole number of ticks/);

    const cadence = base();
    cadence.cadence.supply = 0;
    assert.match(validateScenario(cadence).join('\n'), /cadence\.supply/);

    const offMap = base();
    offMap.victory.objectiveHexes.push(99);
    offMap.forces[0].rallyHex = -1;
    const problems = validateScenario(offMap).join('\n');
    assert.match(problems, /objective hex 99 off-map/);
    assert.match(problems, /rallyHex off-map/);

    const edge = base();
    edge.orderEdge = [[0, 'west']];
    assert.match(validateScenario(edge).join('\n'), /orderEdge/);
  });

  it('buildWorld refuses to build an invalid scenario', () => {
    const bad = base();
    bad.aggregation = 2;
    assert.throws(() => buildWorld(bad), /invalid scenario/);
  });
});

describe('world build', () => {
  it('makes every soldier a record in a structure of arrays (A11)', () => {
    const s = tinyScenario({ forces: [force('a', 0, COMPANY), force('g', 4, { rifles: 38, smg: 0, lmg: 2, hmg: 2, marksmanship: 50 }, 1)] });
    const w = buildWorld(s);
    // 70 + 16 + 2×12 = 110 men; 38 + 2×2 + 2×2 = 46 men
    assert.equal(w.soldiers.n, 156);
    assert.ok(w.soldiers.status instanceof Uint8Array);
    assert.ok(w.soldiers.element instanceof Int32Array);
    assert.equal(w.elements[0].roster, 110);
    assert.equal(w.elements[0].soldierFirst, 0);
    assert.equal(w.elements[0].soldierLast, 110);
    assert.equal(w.elements[1].soldierFirst, 110);
    assert.equal(w.elements[1].soldierLast, 156);
    for (let i = 0; i < w.soldiers.n; i++) {
      assert.equal(w.soldiers.status[i], 0);
      assert.ok(w.soldiers.element[i] === 0 || w.soldiers.element[i] === 1);
      assert.ok(w.soldiers.marksmanship[i] >= 30 && w.soldiers.marksmanship[i] <= 70, 'mean 50 ± 20');
    }
    assert.equal(present(w.elements[0]), 110);
    assert.equal(Object.values(w.elements[0].counts).reduce((a, b) => a + b, 0), 82 + 16 + 12);
    // roster order is fixed: LMG gunners, HMG gunners, LMG assistants, HMG assistants, riflemen, SMG
    const gear = Array.from(w.soldiers.gear.slice(0, 110));
    assert.deepEqual(gear.slice(0, 12), new Array(12).fill(2));
    assert.deepEqual(gear.slice(12, 94), new Array(82).fill(0));
    assert.deepEqual(gear.slice(94), new Array(16).fill(1));
  });

  it('carries the loads the norms prescribe (A7: carried load only)', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY), force('g', 4, { rifles: 38, smg: 0, lmg: 2, hmg: 2, marksmanship: 50 }, 1)] }));
    const a = w.elements[0];
    assert.equal(a.rifleRoundsX1E6, (82 * 120 + 12 * 282) * FX); // 13 224 rounds
    assert.equal(a.smgRoundsX1E6, 16 * 213 * FX);
    assert.equal(a.foodKcalX1E6, 110 * 3450 * 2 * FX); // two days
    assert.equal(a.waterMlX1E6, 110 * 4000 * 1 * FX); // one day
    const g = w.elements[1];
    assert.equal(g.rifleRoundsX1E6, (42 * 120 + 2 * 282 + 2 * 1500) * FX);
    assert.equal(g.smgRoundsX1E6, 0);
    assert.equal(g.counts.rifle, 42);
  });

  it('is a pure function of the scenario: same seed, same world; other seed, other men', () => {
    const s = tinyScenario({ seed: 99, forces: [force('a', 0, COMPANY)] });
    const w1 = buildWorld(s);
    const w2 = buildWorld(s);
    assert.equal(checksum(w1), checksum(w2));
    assert.deepEqual(Array.from(w1.soldiers.marksmanship), Array.from(w2.soldiers.marksmanship));
    const w3 = buildWorld({ ...s, seed: 100 });
    assert.notEqual(checksum(w1), checksum(w3), 'the roster is part of the world checksum');
    assert.notDeepEqual(Array.from(w1.soldiers.marksmanship), Array.from(w3.soldiers.marksmanship));
    // soldiers of one element are drawn from their own index: adding a unit after does not change them
    const w4 = buildWorld({ ...s, forces: [force('a', 0, COMPANY), force('b', 4, COMPANY)] });
    assert.deepEqual(Array.from(w4.soldiers.marksmanship.slice(0, 110)), Array.from(w1.soldiers.marksmanship));
  });

  it('starts at clock 0 with one ScenarioStart event and no runner', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY)] }));
    assert.equal(w.clock, 0);
    assert.equal(w.tick, 0);
    assert.equal(w.over, false);
    assert.equal(w.winner, null);
    assert.deepEqual(w.runners, []);
    assert.equal(w.events.length, 1);
    assert.equal(w.events[0].kind, 'ScenarioStart');
    assert.deepEqual(w.events[0].eids, [0]);
    assert.equal(w.elements[0].posture, 'hold');
  });

  it('places hex centres on a pointy-top lattice', () => {
    const w = buildWorld(tinyScenario({ rows: ['...', '...', '...'], forces: [force('a', 0, COMPANY)] }));
    for (let i = 0; i < 9; i++) {
      const [x, y] = centerMm({ cols: 3, rows: 3, n: 9 }, i, HEX_STEP_MM, 250000);
      assert.equal(w.centerXmm[i], x);
      assert.equal(w.centerYmm[i], y);
    }
    assert.equal(w.centerYmm[3], 375000); // rows are 1.5 edges apart
    assert.equal(w.centerXmm[3], Math.floor(HEX_STEP_MM / 2)); // odd rows half a step east
    assert.equal(w.centerXmm[4], 649519); // (1,1): 1.5 steps east
  });
});

describe('resistance, effectiveness and labour quality (A4, A6)', () => {
  const mk = (rows: string[], posture: 'hold' | 'move', melee = false) => {
    const w = buildWorld(tinyScenario({ rows, forces: [force('a', 4, COMPANY)] }));
    w.elements[0].posture = posture;
    w.elements[0].melee = melee;
    return w;
  };
  const rowsOf = (middle: string): string[] => ['...', middle, '...'];

  it('terrain and posture multiply; melee divides the protection', () => {
    assert.equal(resistPermille(mk(rowsOf('.v.'), 'hold'), mk(rowsOf('.v.'), 'hold').elements[0]), 1380); // village, holding
    const open = mk(rowsOf('...'), 'hold');
    assert.equal(resistPermille(open, open.elements[0]), 1200);
    const moving = mk(rowsOf('...'), 'move');
    assert.equal(resistPermille(moving, moving.elements[0]), 1000);
    const forest = mk(rowsOf('.f.'), 'move');
    assert.equal(resistPermille(forest, forest.elements[0]), 1150);
    const melee = mk(rowsOf('...'), 'move', true);
    assert.equal(resistPermille(melee, melee.elements[0]), 666); // 1000 / 1.5
  });

  it('effectiveness is strength minus suppression; quality is its share of the men', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY)] }));
    const e = w.elements[0];
    assert.equal(effectivenessX1E6(e), 110 * FX);
    assert.equal(qualityX1E6(e), FX);
    e.suppressionX1E6 = 44 * FX; // 40 of 110 men pinned
    assert.equal(effectivenessX1E6(e), 66 * FX);
    assert.equal(qualityX1E6(e), 600000);
    assert.equal(suppressionPct(e), 40);
    e.suppressionX1E6 = 120 * FX; // over-pinned: negative effectiveness, quality floors at zero
    assert.equal(effectivenessX1E6(e), -10 * FX);
    assert.equal(qualityX1E6(e), 0);
    assert.equal(suppressionPct(e), 100);
  });

  it('occupancy masks show who is in a hex', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 4, COMPANY), force('b', 0, COMPANY), force('g', 4, { rifles: 30, smg: 0, lmg: 0, hmg: 0, marksmanship: 50 }, 1)] }));
    const m = occupancyMasks(w);
    assert.equal(m[4], 3); // both sides: a cluster
    assert.equal(m[0], 1);
    assert.equal(m[1], 0);
  });
});

describe('orders are the only way in, and only for the player', () => {
  it('refuses orders to Wehrmacht units, to unknown units and to destroyed units', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY), force('g', 4, { rifles: 30, smg: 0, lmg: 0, hmg: 0, marksmanship: 50 }, 1)] }));
    assert.equal(submitOrder(w, { eid: 1, kind: 'move', route: [4, 3] }), null);
    assert.equal(submitOrder(w, { eid: 7, kind: 'move', route: [0, 1] }), null);
    w.elements[0].casualtyCount = w.elements[0].roster;
    assert.equal(submitOrder(w, { eid: 0, kind: 'move', route: [0, 1] }), null);
    assert.deepEqual(
      w.events.slice(1).map((e) => [e.kind, e.reason]),
      [
        ['OrderRefused', 'not-a-player-unit'],
        ['OrderRefused', 'no-such-element'],
        ['OrderRefused', 'unit-destroyed'],
      ],
    );
    assert.equal(w.runners.length, 0);
    assert.equal(w.nextOrderId, 1);
  });
});

/**
 * Movement (A1 hexes, A3 any tick): the march factory — BU-42 speed, terrain, suppression,
 * contact, and the labour an element in contact splits between closing and fighting.
 * One 250 m hex is 433 013 mm centre to centres; at 4 km/h that is 389.7 s.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OrderInput } from '../src/core/types.ts';
import {
  buildWorld,
  cellImpassable,
  cellOfMm,
  contactLineMm,
  deliver,
  elementSpeedMmPerH,
  grid,
  idiv,
  occupancyMasks,
  planLabour,
  present,
  qualityX1E6,
  servedWeapons,
  step,
  yieldHex,
} from '../src/core/index.ts';
import { hexAtMm } from '../src/core/hex.ts';
import { FX, HEX_STEP_MM, INF_MARCH_MM_PER_H, WEAPONS } from '../src/data/norms.ts';
import { COMPANY, force, run, tinyScenario, toe, walksIntoContact } from './helpers.ts';

const SEC_PER_HEX = HEX_STEP_MM / (INF_MARCH_MM_PER_H / 3600);

/** A world with one company and a march order across four hexes, scheduled at tick 0. */
function walker(tickS: number, rows = ['....'], durationS = 3600): { w: ReturnType<typeof buildWorld>; order: Map<number, OrderInput[]> } {
  const w = buildWorld(tinyScenario({ rows, tickS, durationS, forces: [force('a', 0, COMPANY)] }));
  const order = new Map<number, OrderInput[]>([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]]]);
  return { w, order };
}

/** Clock at which the element first stands in `hex` (running without further orders). */
function clockWhenIn(w: ReturnType<typeof buildWorld>, hex: number, maxTicks: number): number {
  for (let t = 0; t < maxTicks; t++) {
    step(w);
    if (w.elements[0].hex === hex) return w.clock;
  }
  return -1;
}

describe('march speed', () => {
  it('covers one hex in 389.7 s at BU-42 speed, whatever the tick', () => {
    assert.ok(SEC_PER_HEX > 389 && SEC_PER_HEX < 391, `${SEC_PER_HEX}`);
    for (const tickS of [30, 60, 120, 300]) {
      const { w, order } = walker(tickS);
      run(w, 1, order);
      assert.equal(w.elements[0].posture, 'move');
      const arrival = clockWhenIn(w, 1, 3600 / tickS);
      assert.ok(arrival > SEC_PER_HEX && arrival <= SEC_PER_HEX + tickS, `tick ${tickS}: entered at ${arrival}`);
    }
  });

  it('stands in the same hex at a given clock for 30, 60 and 120 s ticks', () => {
    const positions = [30, 60, 120].map((tickS) => {
      const { w, order } = walker(tickS, ['....'], 1800);
      run(w, 1, order);
      const at: Record<number, number> = {};
      for (let t = 0; t < 1800 / tickS; t++) {
        step(w);
        for (const probe of [900, 1200, 1800]) if (w.clock >= probe && at[probe] === undefined) at[probe] = w.elements[0].hex; // first tick boundary at or after the probe
      }
      return at;
    });
    for (const p of positions) assert.deepEqual(p, { 900: 2, 1200: 3, 1800: 3 });
  });

  it('keeps integer state while moving', () => {
    const { w, order } = walker(45, ['....'], 900); // a tick that does not divide the hour
    run(w, 20, order);
    for (const e of w.elements) {
      assert.ok(Number.isInteger(e.bankedMm), `banked ${e.bankedMm}`);
      assert.ok(Number.isInteger(e.legSpeedMmPerH));
      assert.ok(Number.isInteger(e.legStartClock));
    }
  });

  it('ends in hold when the route is done', () => {
    const { w, order } = walker(60);
    run(w, 30, order);
    assert.equal(w.elements[0].hex, 3);
    assert.equal(w.elements[0].posture, 'hold');
    assert.deepEqual(w.elements[0].route, []);
  });

  it('slows down in forest: the footprint weights the ground it is crossing (M1.1c)', () => {
    const { w, order } = walker(60, ['.ff.']);
    run(w, 1, order);
    const arrival = clockWhenIn(w, 1, 120);
    const openHexS = SEC_PER_HEX; // 389.7 s on open ground
    const forestHexS = SEC_PER_HEX / 0.6; // 649.5 s in pure forest
    assert.ok(arrival > openHexS + 60, `${arrival}: slower than open ground`);
    assert.ok(arrival <= forestHexS + 60, `${arrival}: no slower than pure forest`);
  });

  it('march cost is monotone in the forest share under the footprint (M1.1c)', () => {
    const hours = (rows: string[]): number => {
      const w = buildWorld(tinyScenario({ rows, durationS: 3600, forces: [force('a', 0, COMPANY)] }));
      step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
      while (w.elements[0].hex !== 1 && w.clock < 3600) step(w);
      return w.clock;
    };
    const open = hours(['....']);
    const edge = hours(['.f..']); // the forest begins in the hex being entered
    const deep = hours(['.ff.']); // the forest continues past it
    assert.ok(open < edge, `open ${open} < forest edge ${edge}`);
    assert.ok(edge <= deep, `edge ${edge} <= deeper forest ${deep}`);
  });

  it('moves at 75 % of march speed while yielding, then rallies within a minute of arriving', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 1800, forces: [force('a', 0, COMPANY)] }));
    const e = w.elements[0];
    e.posture = 'yield';
    e.ineffective = true;
    e.suppressionX1E6 = e.roster * FX; // it yielded because nobody was left able to act
    e.route = [1];
    const v = elementSpeedMmPerH(w, e, occupancyMasks(w));
    assert.equal(v, 3000000);
    const arrival = clockWhenIn(w, 1, 60);
    const yieldHexS = SEC_PER_HEX / 0.75; // 519.6 s
    assert.ok(arrival > yieldHexS && arrival <= yieldHexS + 60, `${arrival}`);
    // the leg done, the unit is out of contact: control returns as soon as a man
    // can act (Order 227), so within a minute or two of arriving it holds
    assert.ok(e.route.length === 0);
    const rallied = w.events.some((x) => x.kind === 'ElementRallied');
    if (!rallied) {
      step(w); // one more minute: the rally lands
      assert.ok(w.events.some((x) => x.kind === 'ElementRallied'));
    }
    assert.equal(e.ineffective, false);
  });

  it('is slowed by suppression (A6: a global cut in labour quality)', () => {
    const { w, order } = walker(60);
    const e = w.elements[0];
    e.suppressionX1E6 = 22 * FX; // 20 of 110 men pinned
    const masks = occupancyMasks(w);
    e.posture = 'move';
    e.route = [1];
    assert.equal(elementSpeedMmPerH(w, e, masks), 3200000);
    e.route = [];
    e.posture = 'hold';
    run(w, 1, order);
    const arrival = clockWhenIn(w, 1, 60);
    const pinnedHexS = SEC_PER_HEX / 0.8; // 487.1 s; recovery lifts it a little on the way
    assert.ok(arrival > pinnedHexS && arrival <= pinnedHexS + 60, `${arrival}`);
    void toe;
  });

  it('does not enter the stream and does not jump', () => {
    const w = buildWorld(tinyScenario({ rows: ['.s..'], durationS: 600, forces: [force('a', 0, COMPANY)] }));
    run(w, 10, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2] }]]]));
    assert.equal(w.elements[0].hex, 0);
    assert.equal(w.elements[0].posture, 'hold');
    const blocked = w.events.find((x) => x.kind === 'OrderBlocked');
    assert.equal(blocked?.reason, 'impassable-or-non-adjacent-step');
  });

  it('stops on entering a hex the enemy holds, even on a long tick', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], tickS: 600, durationS: 3600, forces: [force('a', 0, COMPANY), force('g', 1, toe(30, 0, 0, 0), 1, { rallyHex: 1 })] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]]]));
    assert.equal(w.elements[0].hex, 1); // entered, and did not walk on to 2 in the same step
    assert.deepEqual(w.elements[0].route, [2, 3]);
  });

  it('the position is continuous, and the address flips at arrival (M1.1c)', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY)] }));
    const e = w.elements[0];
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
    let crossings = 0;
    let wasIn = 0;
    let steps = 0;
    while (e.hex !== 3 && steps < 200) {
      step(w);
      steps++;
      const geo = hexAtMm(grid(w), e.xmm, e.ymm, HEX_STEP_MM, 250000);
      if (geo !== wasIn) {
        crossings++;
        wasIn = geo;
      }
    }
    assert.equal(e.hex, 3, 'the march completed');
    assert.equal(crossings, 3, 'three boundary crossings for three legs');
    assert.equal(e.xmm, w.centerXmm[3], 'ends at the destination centre');
  });

  it('impassable painted ground blocks the march at the leading edge (M1.1c)', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 3600,
        forces: [force('a', 0, COMPANY)],
        extra: {
          map: {
            cols: 4,
            rows: 1,
            rowsTerrain: ['....'],
            legend: { '.': 'open' },
            layers: [{ kind: 'disc', at: { r: 0, c: 1 }, radiusMm: 120000, material: 'water', weightPermille: 1000 }],
          },
        },
      }),
    );
    const e = w.elements[0];
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2] }]);
    for (let i = 0; i < 12 && e.hex !== 1; i++) step(w);
    assert.equal(e.hex, 0, 'the water parks the march');
    assert.ok(e.route.length > 0, 'the route stands, waiting for ground it can walk');
    const blocked = w.events.filter((x) => x.kind === 'Blocked');
    assert.ok(blocked.length >= 1, `the blockage is announced (${blocked.length} events)`);
    assert.equal(blocked[0].eid, 0);
    // the men are parked on passable ground, short of the water
    const f = w.field;
    const probe = cellOfMm(f, e.xmm, e.ymm);
    assert.equal(cellImpassable(f, probe), false, 'parked on passable ground');
  });
});

describe('the labour split in contact', () => {
  const LINE = contactLineMm(); // the middle of the hex: where the two sides meet

  /** Rounds an element fires in one 60 s step with `rifles` riflemen, all 16 SMGs and all 12 LMGs (X1E6). */
  const roundsAMinute = (rifles: number): number =>
    Math.floor((rifles * WEAPONS.rifle.roundsPerHourX1E6 + 16 * WEAPONS.smg.roundsPerHourX1E6 + 12 * WEAPONS.lmg.roundsPerHourX1E6) / 60);

  it('does not fire in the step it walks into contact, then closes with half its heads at half speed', () => {
    const w = walksIntoContact();
    const a = w.elements[0];
    const g = w.elements[1];
    assert.equal(a.hex, 1);
    assert.deepEqual([...a.route], [2, 3], 'the route goes on, but the hex is not crossed');
    // the step of entry: every head was marching, so nobody fired
    assert.equal(a.lastMarchHeads, 110);
    assert.equal(a.lastFightHeads, 0);
    assert.equal(a.lastVolumeX1E6, 0);
    assert.ok(g.lastVolumeX1E6 > 0, 'the defender fired on it as it came in');
    // the next step: the compression ramp — one deploying sub-step in, a third of
    // the share has arrived in line and fights, the rest are still walking in
    step(w);
    assert.equal(a.lastMarchHeads, 77);
    assert.equal(a.lastFightHeads, 33);
    assert.deepEqual(servedWeapons(a, a.lastFightHeads), { rifle: 0, smg: 9, lmg: 12, hmg: 0 }, 'the crew-served guns are staffed first out of the arrived share');
    // the speed re-plans at the current state: sample the plan the same way
    const p2 = planLabour(w, a, occupancyMasks(w));
    const expected = idiv(deliver(p2.marchHeads * INF_MARCH_MM_PER_H, qualityX1E6(a)), p2.heads);
    assert.ok(expected > 1900000 && expected < 2800000, `the deploying march at live labour quality: ${expected}`);
    assert.equal(elementSpeedMmPerH(w, a, occupancyMasks(w)), expected);
    const everyone = roundsAMinute(70);
    const served = servedWeapons(a, a.lastFightHeads);
    const fireBase = Math.floor((served.rifle * 3e6 + served.smg * 50e6 + served.lmg * 93.7e6) / 60);
    assert.ok(Math.abs(a.lastVolumeX1E6 - fireBase) <= 1, `${a.lastVolumeX1E6} against ${fireBase}`);
    // the crew-served weapons come first, so a third of the heads still put out most of the volume
    assert.ok(fireBase / everyone > 0.7 && fireBase / everyone < 0.8, `the arrived share keeps ${((100 * fireBase) / everyone).toFixed(1)} % of the volume`);
    // suppression cuts the closing exactly as it cuts the advance: labour quality is one global share
    a.suppressionX1E6 = 22 * FX;
    const p3 = planLabour(w, a, occupancyMasks(w));
    const expectedPinned = idiv(deliver(p3.marchHeads * INF_MARCH_MM_PER_H, qualityX1E6(a)), p3.heads);
    const expectedFree = idiv(deliver(p3.marchHeads * INF_MARCH_MM_PER_H, FX), p3.heads);
    assert.ok(Math.abs(elementSpeedMmPerH(w, a, occupancyMasks(w)) - expectedPinned) <= 1, 'marching at the pinned labour quality');
    assert.ok(Math.abs(expectedPinned - Math.floor((expectedFree * 8) / 10)) <= 1, 'suppression 22 of 110: quality is one global 0.8 share');
  });

  it('closes half a hex and stops there: a stalled assault is a fire fight, whatever the tick', () => {
    const closing = [60, 300].map((tickS) => {
      const w = walksIntoContact(tickS);
      const a = w.elements[0];
      // both ticks are made of the same 60 s sub-steps: at 0h10 each has had four of them since the entry
      while (w.clock < 600) step(w);
      const into = a.bankedMm;
      assert.ok(into > 0 && into < LINE, `tick ${tickS}: closing, ${into} mm into the hex`);
      assert.ok(a.lastMarchHeads > 0 && a.lastMarchHeads < 110, `tick ${tickS}: the compression ramp is walking (${a.lastMarchHeads} marching)`);
      while (w.clock < 1200) step(w);
      assert.equal(a.hex, 1, `tick ${tickS}: a hex the enemy holds is not crossed`);
      assert.deepEqual([...a.route], [2, 3]);
      assert.ok(a.bankedMm <= LINE, `tick ${tickS}: the ground gain is capped at the line of contact`);
      assert.ok(elementSpeedMmPerH(w, a, occupancyMasks(w)) <= 100000, `tick ${tickS}: the assault crawls once the ramp is nearly done (${elementSpeedMmPerH(w, a, occupancyMasks(w))} mm/h)`);
      assert.ok(a.lastFightHeads >= present(a) - 2, `tick ${tickS}: the line is all but formed (${a.lastFightHeads} fighting)`);
      return into;
    });
    assert.equal(closing[1], closing[0], 'the same distance at the same clock');
  });

  it('keeps the ground it closed: when the enemy gives way, half a hex is left', () => {
    const w = walksIntoContact();
    const a = w.elements[0];
    const g = w.elements[1];
    while (a.bankedMm < LINE) step(w);
    const from = w.clock;
    yieldHex(w, g); // the platoon breaks and pulls out of the hex
    const arrival = clockWhenIn(w, 2, 60);
    const leaving = SEC_PER_HEX / 0.75; // 519.6 s: the time the platoon needs to clear the hex
    const rest = (HEX_STEP_MM - LINE) / (INF_MARCH_MM_PER_H / 3600); // 194.9 s: the half hex still to go
    assert.ok(arrival - from > leaving + rest, `${arrival - from} s: it waits for the hex to clear`);
    assert.ok(arrival - from <= leaving + rest + 2 * 60, `${arrival - from} s against ${leaving + rest}`);
  });
});

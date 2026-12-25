/**
 * The ordered fighting retreat (the fightingRetreat doctrine). The labour split of
 * a closing assault run in reverse: an element told to retreat that is in contact
 * marches out with retreatMarchPct of its heads while the rest keep firing, so it
 * leaves the hex fighting instead of holding until broken and fleeing with nobody
 * firing (A6). These tests pin the rule and then walk the effectiveness ladder
 * the doctrine exists for: the same order at 0, 20, 40, 60 and 80 % suppressed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrder,
  buildWorld,
  checksum,
  elementSpeedMmPerH,
  occupancyMasks,
  planLabour,
  servedWeapons,
  step,
} from '../src/core/index.ts';
import { DESIGN } from '../src/data/norms.ts';
import { hourlyNeedX1E6 } from '../src/core/combat.ts';
import type { OrderInput, World } from '../src/core/types.ts';
import { COMPANY, eventsOf, force, toe, tinyScenario } from './helpers.ts';

const LINE = 216506; // the line of contact, half a hex, on the 250 m demo lattice
const RETREAT: OrderInput = { eid: 0, kind: 'retreat', route: [1, 0] };

/**
 * A doctrined company, walked into the German platoon's hex and closed to the line of
 * contact, then pinned by exactly `suppressedMen` man-equivalents (the order itself is
 * submitted later: the suppression is what the unit carries INTO the withdrawal).
 */
export function inContactWithDoctrine(suppressedMen = 0, seed = 1, germanToe = toe(30)): World {
  const w = buildWorld(
    tinyScenario({
      rows: ['.....'],
      tickS: 60,
      durationS: 3 * 3600,
      seed,
      forces: [
        force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'] }),
        force('g', 1, germanToe, 1, { rallyHex: 4 }),
      ],
    }),
  );
  step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
  while (w.elements[0].hex !== 1) step(w);
  while (w.elements[0].bankedMm < LINE) step(w);
  if (suppressedMen > 0) w.elements[0].suppressionX1E6 = suppressedMen * 1e6;
  return w;
}

/** Run until the company is out of hex 1 and no runner is in transit. */
function untilOut(w: World): void {
  let guard = 0;
  while (!w.over && (w.elements[0].hex === 1 || w.runners.length > 0)) {
    step(w);
    if (++guard > 2000) throw new Error('retreat never finished');
  }
}

describe('the fightingRetreat doctrine (the ordered retreat)', () => {
  it('is refused for a force not trained in it: it holds until it wins or breaks', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['.....'],
        forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 4 })],
      }),
    );
    step(w, [{ eid: 0, kind: 'retreat', route: [0, 1] }]); // delivered at once: the unit stands on the start hex
    const refused = eventsOf(w, 'OrderRefused');
    assert.equal(refused.length, 1);
    assert.equal(refused[0].reason, 'not-trained-fighting-retreat');
    // and it still takes the hex the plain way: the closing split, not a withdrawal
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
    while (w.elements[0].hex !== 1) step(w);
    const plan = planLabour(w, w.elements[0], occupancyMasks(w));
    assert.equal(plan.march, 'close');
    assert.equal(plan.marchHeads, Math.floor((110 * DESIGN.contactMarchPct) / 100));
  });

  it('splits the element told to retreat: part of its heads march out, the rest are its fire base', () => {
    const w = inContactWithDoctrine();
    step(w, [RETREAT]);
    while (w.runners.length > 0) step(w); // the runner reaches the unit in the contact hex (A8)
    const a = w.elements[0];
    assert.equal(a.posture, 'retreat');
    const plan = planLabour(w, a, occupancyMasks(w));
    assert.equal(plan.march, 'retreat');
    assert.equal(plan.marchHeads, Math.floor((110 * DESIGN.retreatMarchPct) / 100));
    assert.equal(a.lastMarchHeads, plan.marchHeads);
    assert.equal(a.lastFightHeads, 110 - plan.marchHeads);
    // the fire base keeps the automatic weapons: all LMGs stay crewed on 55 of 110 heads
    assert.equal(servedWeapons(a, a.lastFightHeads).lmg, 12);
    // the event fires on the transition into the split, once
    const fw = eventsOf(w, 'FightingWithdrawal');
    assert.equal(fw.length, 1);
    assert.equal(fw[0].hex, 1);
    assert.equal(fw[0].to, 0);
  });

  it('is not capped by the line of contact: the withdrawal finishes its leg and leaves the hex', () => {
    // the German two hexes in, so the retreat route [2, 1, 0] has a second, contact-free leg
    const w = buildWorld(
      tinyScenario({
        rows: ['.....'],
        durationS: 3 * 3600,
        forces: [
          force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'] }),
          force('g', 2, toe(30), 1, { rallyHex: 4 }),
        ],
      }),
    );
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
    while (w.elements[0].hex !== 2) step(w);
    while (w.elements[0].bankedMm < LINE) step(w);
    step(w, [{ eid: 0, kind: 'retreat', route: [2, 1, 0] }]);
    let guard = 0;
    while (!w.over && (w.elements[0].hex === 2 || w.runners.length > 0)) {
      step(w);
      if (++guard > 2000) throw new Error('retreat never finished');
    }
    const a = w.elements[0];
    assert.equal(a.hex, 1);
    assert.ok(eventsOf(w, 'EngagementEnd').some((e) => e.hex === 2));
    assert.equal(eventsOf(w, 'FightingWithdrawal').length, 1);
    // out of contact the retreat is a march like any other: everyone walks, nobody fights
    const plan = planLabour(w, a, occupancyMasks(w));
    assert.equal(plan.march, 'advance');
    assert.equal(plan.marchHeads, 110);
    while (!w.over && a.route.length > 0) step(w);
    assert.equal(a.hex, 0);
    assert.equal(a.posture, 'hold');
  });

  it('marches at half its heads on the ground it leaves by, slower than flight, but fires all the way', () => {
    const w = inContactWithDoctrine();
    step(w, [RETREAT]);
    while (w.runners.length > 0) step(w);
    const a = w.elements[0];
    // 50 % of the heads at full quality on open ground (hex 0 rates the leg, 4 km/h norm).
    // The suppression of the closing fight is zeroed: the formula, not the history, is under test.
    a.suppressionX1E6 = 0;
    const plan = planLabour(w, a, occupancyMasks(w));
    assert.equal(plan.marchHeads, 55);
    assert.equal(elementSpeedMmPerH(w, a, occupancyMasks(w)), (4e6 * plan.marchHeads) / plan.heads);
    assert.equal(plan.heads, 110);
    // the same unit broken and yielding: 75 % of BU-42 on raw heads, nobody firing — faster, but silent
    const y = inContactWithDoctrine();
    const b = y.elements[0];
    b.posture = 'yield';
    b.route = [0];
    assert.equal(elementSpeedMmPerH(y, b, occupancyMasks(y)), 3e6);
    // while retreating the fire base still hurts the pursuer (8 seeds)
    let germanLosses = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const x = inContactWithDoctrine(0, seed);
      step(x, [{ ...RETREAT }]);
      let g = 0;
      while (!x.over && (x.elements[0].hex === 1 || x.runners.length > 0)) {
        step(x);
        if (++g > 2000) throw new Error('retreat never finished');
      }
      germanLosses += x.elements[1].casualtyCount;
    }
    assert.ok(germanLosses > 0, 'the fire base should hurt the pursuer sometimes');
  });

  it('cannot be walked into the enemy: a retreat whose next hex he holds is not a way out', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['.....'],
        forces: [
          force('a', 2, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'] }),
          force('g1', 2, toe(30), 1, { rallyHex: 4 }),
          force('g2', 1, toe(30), 1, { rallyHex: 4 }),
        ],
      }),
    );
    applyOrder(w, w.elements[0], { id: 1, eid: 0, kind: 'retreat', route: [2, 1], submitClock: w.clock });
    const a = w.elements[0];
    assert.equal(a.posture, 'retreat');
    const blocked = planLabour(w, a, occupancyMasks(w));
    assert.equal(blocked.march, 'none');
    assert.equal(blocked.marchHeads, 0);
    assert.equal(blocked.heads - blocked.marchHeads, 110); // it fights with everyone while the way out is held
    // and when the German steps out of the way, the withdrawal starts by itself
    w.elements[2].hex = 4;
    const after = planLabour(w, a, occupancyMasks(w));
    assert.equal(after.march, 'retreat');
    assert.equal(after.marchHeads, 55);
  });

  it('a broken retreat degrades into flight: pass 4 yields the hex like any other', () => {
    const w = inContactWithDoctrine(0, 1, COMPANY); // a full German company opposite
    step(w, [RETREAT]);
    while (w.runners.length > 0) step(w);
    const a = w.elements[0];
    assert.equal(a.posture, 'retreat');
    a.suppressionX1E6 = 109 * 1e6; // one man short of fully pinned
    let guard = 0;
    while (!w.over && a.posture === 'retreat') {
      step(w);
      if (++guard > 100) break;
    }
    assert.equal(a.posture, 'yield');
    assert.ok(eventsOf(w, 'ElementIneffective').length >= 1);
  });

  it('the same order is the same battle: seed, order log and checksum (spec §13)', () => {
    const run = (): string => {
      const w = inContactWithDoctrine(44);
      step(w, [RETREAT]);
      untilOut(w);
      return checksum(w);
    };
    assert.equal(run(), run());
  });

  it('is robust to the tick: the withdrawal leg takes the same time to within a sub-step, whatever the tick', () => {
    const spans: number[] = [];
    for (const tickS of [30, 60, 120]) {
      const w = buildWorld(
        tinyScenario({
          rows: ['.....'],
          tickS,
          durationS: 3 * 3600,
          forces: [
            force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'] }),
            force('g', 1, toe(30), 1, { rallyHex: 4 }),
          ],
        }),
      );
      step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
      while (w.elements[0].hex !== 1) step(w);
      while (w.elements[0].bankedMm < LINE) step(w);
      step(w, [RETREAT]);
      untilOut(w);
      // the runner is done delivering by now: the last delivery is the retreat order
      const deliveries = eventsOf(w, 'OrderDelivered');
      const delivered = deliveries[deliveries.length - 1].clock;
      spans.push(w.clock - delivered);
    }
    // a hex is entered at a sub-step boundary (A3: the plan is made once per sub-step),
    // so the leg may end up to one sub-step earlier or later than the exact time
    const [s30, s60, s120] = spans;
    assert.ok(Math.abs(s30 - s60) <= 60, `30 s vs 60 s: ${spans}`);
    assert.ok(Math.abs(s120 - s60) <= 60, `120 s vs 60 s: ${spans}`);
    assert.ok(s60 > 600 && s60 < 900, `the leg should be ~13 min of marching: ${spans}`);
  });
});

/** The retreat-at-varying-effectiveness experiment (SCENARIOS.md, "The Fighting Retreat"). */
describe('a fighting retreat told at varying levels of combat effectiveness', () => {
  const LEVELS = [0, 22, 44, 66, 88];

  it('takes longer to leave the hex the more suppressed the unit already is, and gets out at every level', () => {
    const rows: { suppressed: number; qualityPct: number; minutes: number; germanLosses: number }[] = [];
    for (const men of LEVELS) {
      const w = inContactWithDoctrine(men);
      const a = w.elements[0];
      const t0 = w.clock;
      step(w, [RETREAT]);
      untilOut(w);
      rows.push({
        suppressed: men,
        qualityPct: Math.round((100 * (110 - men)) / 110),
        minutes: (w.clock - t0) / 60,
        germanLosses: w.elements[1].casualtyCount,
      });
      assert.equal(a.hex, 0, `suppressed ${men}: the unit must get out of the hex`);
    }
    // monotonically slower as effectiveness falls (integer minutes may tie)
    for (let i = 1; i < rows.length; i++) {
      assert.ok(rows[i].minutes >= rows[i - 1].minutes, `not monotone: ${JSON.stringify(rows)}`);
    }
    assert.ok(rows[rows.length - 1].minutes > rows[0].minutes * 2, '80 % suppressed must take more than twice as long');
    console.log('effectiveness ladder:', JSON.stringify(rows));
  });
});

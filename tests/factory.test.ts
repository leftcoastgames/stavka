/**
 * The universal resolution mechanic (spec §1 decision 2) and the labour budget that keeps the combat and march
 * factories honest: served = min(capital, heads/crew); issued = min(need, stock); gross = served × norm × issued/need;
 * output = gross × labour quality. A head marches or it fights — planLabour divides the heads and both factories read the plan.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Element, World } from '../src/core/types.ts';
import { EXIT_EAST, EXIT_WEST } from '../src/core/types.ts';
import {
  buildWorld,
  contactLineMm,
  crewed,
  deliver,
  fightHeads,
  hexBoundaryMm,
  idiv,
  issue,
  labourPhase,
  marchSpeedMmPerH,
  marchable,
  occupancyMasks,
  planLabour,
  present,
  qualityX1E6,
  footprintLineFrontageMm,
} from '../src/core/index.ts';
import { FX, HEX_STEP_MM, INF_MARCH_MM_PER_H } from '../src/data/norms.ts';
import { COMPANY, force, tinyScenario, toe } from './helpers.ts';

/** A Soviet company in hex 0 and a German platoon in hex 1. */
function pair(rows = ['....']): { w: World; a: Element; g: Element } {
  const w = buildWorld(tinyScenario({ rows, forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 1 })] }));
  const [a, g] = w.elements;
  return { w, a, g };
}

/** The company's labour plan for a sub-step starting now, with the occupancy as it stands. */
const planOf = (w: World, a: Element): ReturnType<typeof planLabour> => planLabour(w, a, occupancyMasks(w));

/** The company in contact: standing in the platoon's hex with a route on through it, deployed halfway. */
function closing(): { w: World; a: Element } {
  const { w, a } = pair();
  a.hex = 1;
  a.posture = 'move';
  a.route = [2];
  a.compressionMm = 110000; // deployed halfway: the m0 55/55 split is the ramp's midpoint
  return { w, a };
}

describe('the universal resolution mechanic (spec §1, decision 2)', () => {
  it('crews its capital Leontief-style: men and equipment only work together', () => {
    assert.equal(crewed(12, 2, 110), 12, '110 heads serve all 12 LMGs');
    assert.equal(crewed(12, 2, 23), 11, '23 heads: eleven guns, the twelfth has a crew a man short');
    assert.equal(crewed(12, 2, 3), 1, 'a gun whose crew is a man short is not served');
    assert.equal(crewed(12, 2, 0), 0);
    // on foot a man is his own capital: one piece per head, no crew
    assert.equal(crewed(110, 1, 110), 110);
    assert.equal(crewed(55, 1, 55), 55);
  });

  it('issues a process the share of its input that the stock covers', () => {
    assert.deepEqual(issue(100, 250), { gotX1E6: 100, fracX1E6: FX });
    assert.deepEqual(issue(100, 25), { gotX1E6: 25, fracX1E6: 250000 });
    assert.deepEqual(issue(100, 0), { gotX1E6: 0, fracX1E6: 0 });
    // a process that needs nothing (the march in M0) runs at full issue
    assert.deepEqual(issue(0, 0), { gotX1E6: 0, fracX1E6: FX });
  });

  it('delivers the gross output times the labour quality', () => {
    assert.equal(deliver(1000, 800000), 800);
    assert.equal(deliver(1000, 0), 0);
    assert.equal(deliver(123456789, FX), 123456789, 'full quality leaves the gross output untouched, exactly');
  });

  it('resolves a marching man through the same steps as a firing one', () => {
    const { w, a } = pair();
    a.posture = 'move';
    a.route = [1];
    a.suppressionX1E6 = 22 * FX; // 20 of 110 men pinned
    assert.equal(qualityX1E6(a), 800000, 'labour quality is 1 - suppressed / strength');
    // served: 110 pieces of foot capital, one per head. issued: the march consumes nothing.
    // norm: BU-42 on open ground. output: what the labour delivers. advance: spread over the element.
    const expected = idiv(deliver(crewed(110, 1, 110) * INF_MARCH_MM_PER_H, qualityX1E6(a)), 110);
    assert.equal(expected, 3200000);
    assert.equal(marchSpeedMmPerH(w, a, planOf(w, a)), expected);
  });
});

describe('one labour budget per element', () => {
  it('marches with everyone, and so fights with nobody, out of contact', () => {
    const { w, a } = pair();
    a.posture = 'move';
    a.route = [1];
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 110, march: 'advance', leg: 1 });
    assert.equal(fightHeads(planOf(w, a)), 0);
  });

  it('gives the march no heads where there is nothing to walk', () => {
    // the stream is in hex 1, the platoon behind it in hex 3
    const w = buildWorld(tinyScenario({ rows: ['.s..'], forces: [force('a', 0, COMPANY), force('g', 3, toe(30), 1, { rallyHex: 3 })] }));
    const stream = w.elements[0];
    stream.posture = 'move';
    stream.route = [1]; // the stream cannot be entered
    assert.deepEqual(planOf(w, stream), { heads: 110, marchHeads: 0, march: 'none', leg: -1 });
    const p = pair();
    p.a.posture = 'move';
    p.a.route = [];
    assert.deepEqual(planOf(p.w, p.a), { heads: 110, marchHeads: 0, march: 'none', leg: -1 }, 'no route');
    p.a.posture = 'hold';
    p.a.route = [1];
    assert.deepEqual(planOf(p.w, p.a), { heads: 110, marchHeads: 0, march: 'none', leg: -1 }, 'only a move order marches');
  });

  it('does not split on the defensive: a formed holder fights with everyone', () => {
    const { w, a } = pair();
    a.hex = 1;
    a.posture = 'hold';
    a.compressionMm = footprintLineFrontageMm(110); // the firing line is formed
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 0, march: 'none', leg: -1 });
    assert.equal(fightHeads(planOf(w, a)), 110);
  });

  it('a march blob caught by contact fights with nobody and deploys (M1.1d)', () => {
    const { w, a } = pair();
    a.hex = 1;
    a.posture = 'move';
    a.route = [2];
    a.compressionMm = 0;
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 110, march: 'close', leg: 2 }, 'the ambush penalty: all heads deploying, nobody fires yet');
    assert.equal(fightHeads(planOf(w, a)), 0);
  });

  it('splits the heads of an element that is in contact and is not holding', () => {
    const { w, a } = closing();
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 55, march: 'close', leg: 2 });
    assert.equal(fightHeads(planOf(w, a)), 55, 'the other half is the fire base');
  });

  it('ends the split at the line of contact: the arrived share fights, the rest deploys in place', () => {
    const { w, a } = closing();
    a.bankedMm = contactLineMm() - 1;
    assert.equal(planOf(w, a).march, 'close');
    a.bankedMm = contactLineMm();
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 55, march: 'none', leg: 2 }, 'stalled at the line, mid-ramp: the arrived half fights');
    a.compressionMm = footprintLineFrontageMm(110); // the line formed: every head fights
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 0, march: 'none', leg: -1 });
    assert.equal(fightHeads(planOf(w, a)), 110);
  });

  it('splits the heads of an assault whose route ends in the hex the enemy holds too', () => {
    // A unit ordered TO the hex is not on the defensive until it has closed to the line:
    // it closes with its deployed share inside its own hex, like a unit passing through.
    const { w, a } = pair();
    a.hex = 1;
    a.posture = 'move';
    a.route = [];
    a.compressionMm = 110000; // deployed halfway: the m0 55/55 split is the ramp's midpoint
    const plan = planOf(w, a);
    assert.deepEqual(plan, { heads: 110, marchHeads: 55, march: 'close', leg: 1 });
    assert.equal(marchSpeedMmPerH(w, a, plan), 2000000, 'the ground of its own hex rates the closing');
    a.bankedMm = contactLineMm();
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 55, march: 'none', leg: 1 }, 'stalled at the line: the arrived share fights, the rest deploys in place');
    assert.equal(fightHeads(planOf(w, a)), 55);
    a.compressionMm = footprintLineFrontageMm(110); // the line formed: every head fights
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 0, march: 'none', leg: -1 });
    assert.equal(fightHeads(planOf(w, a)), 110);
    a.posture = 'hold';
    assert.equal(planOf(w, a).march, 'none', 'a holder never closes');
  });

  it('walks an off-map exit only from the edge its line of retreat leaves by', () => {
    const w = buildWorld(tinyScenario({ rows: ['...'], forces: [force('a', 2, COMPANY, 0, { retreatEdge: 'east', rallyHex: 2 })] }));
    const a = w.elements[0];
    a.posture = 'move';
    a.route = [EXIT_EAST];
    assert.equal(marchable(w, a), true, 'on the east edge, with its retreat leading off it');
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 110, march: 'advance', leg: 2 });
    a.route = [EXIT_WEST];
    assert.equal(marchable(w, a), false, 'not by the west edge');
    a.route = [EXIT_EAST];
    a.hex = 1;
    assert.equal(marchable(w, a), false, 'not before it has reached the edge');
    assert.equal(planOf(w, a).march, 'none');
    const p = pair();
    p.a.hex = 3; // the east edge of a four-hex row, but with no line of retreat off the map
    p.a.posture = 'move';
    p.a.route = [EXIT_EAST];
    assert.equal(marchable(p.w, p.a), false, 'a unit whose retreat is on the map cannot leave it');
  });

  it('puts every head into a withdrawal, so a withdrawing element fires with nobody', () => {
    const { w, a } = closing();
    a.posture = 'yield';
    assert.deepEqual(planOf(w, a), { heads: 110, marchHeads: 110, march: 'withdraw', leg: 2 });
    assert.equal(fightHeads(planOf(w, a)), 0);
  });

  it('counts whole heads, down to a unit with no men left', () => {
    const { w, a } = closing();
    a.casualtyCount = a.roster - 21;
    assert.deepEqual(planOf(w, a), { heads: 21, marchHeads: 10, march: 'close', leg: 2 }, 'the odd head fights');
    a.casualtyCount = a.roster;
    assert.deepEqual(planOf(w, a), { heads: 0, marchHeads: 0, march: 'none', leg: -1 });
  });

  it('plans every element each sub-step, and accounts for every head', () => {
    const { w, a, g } = pair();
    a.hex = 1;
    a.posture = 'move';
    a.route = [2];
    g.posture = 'hold';
    const plans = labourPhase(w);
    assert.equal(plans.length, w.elements.length);
    assert.deepEqual(plans.map((p) => p.march), ['close', 'none']);
    for (const e of w.elements) {
      assert.equal(plans[e.id].heads, present(e));
      assert.equal(e.lastMarchHeads + e.lastFightHeads, present(e), `element ${e.id}`);
      assert.equal(e.lastMarchHeads, plans[e.id].marchHeads);
      assert.equal(e.lastFightHeads, fightHeads(plans[e.id]));
    }
  });

  it('puts the line of contact in the middle of the hex, and the boundary in the other middle', () => {
    assert.equal(contactLineMm(), idiv(HEX_STEP_MM, 2));
    assert.ok(contactLineMm() > 0 && contactLineMm() < HEX_STEP_MM);
    assert.equal(hexBoundaryMm() + contactLineMm(), HEX_STEP_MM, 'a hex step is a half hex to the boundary, then the half hex the line of contact allows');
  });
});

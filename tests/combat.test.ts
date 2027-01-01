/**
 * The combat factory (A2, A4–A6, A11, A14), calibrated between the Dupuy brackets: a same-hex duel costs each
 * side about 2 % of strength per contact hour, suppression settles where fire and recovery balance, and an assault
 * carries a hex only once the defence passes the tipping point. Quoted numbers were measured with these seeds, with tolerances.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Posture, Scenario, World } from '../src/core/types.ts';
import {
  buildWorld,
  footprintLineFrontageMm,
  contactLineMm,
  effectivenessX1E6,
  elementsInHex,
  exitToward,
  findClusters,
  inflictPerLaborHourX1E6,
  meanMarksmanshipX100,
  occupancyMasks,
  present,
  qualityX1E6,
  recoveryPhase,
  resistPermille,
  servedWeapons,
  sideLosses,
  step,
  yieldHex,
} from '../src/core/index.ts';
import {
  CASUALTIES_PER_ROUND_X1E6,
  DESIGN,
  FX,
  HEX_STEP_MM,
  REFERENCE_COMPANY,
  REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6,
  REFERENCE_RIFLES_SERVED,
  SUPPRESSION_PER_ROUND_X1E6,
  WEAPONS,
} from '../src/data/norms.ts';
import { eventsOf, force, run, tinyScenario, toe, walksIntoContact, COMPANY } from './helpers.ts';

const H = 3600;
const ENEMY = { ...COMPANY };
type Element = World['elements'][number];

/** Man-equivalents of suppression (the state is X1E6 fixed point). */
const supMen = (e: Element): number => e.suppressionX1E6 / 1e6;
const effectivePct = (e: Element): number => (100 * effectivenessX1E6(e)) / (present(e) * FX);

/** Companies sharing one hex from the start, in the given postures. */
function inOneHex(s: Scenario, postures: Posture[]): World {
  const w = buildWorld(s);
  w.elements.forEach((e, i) => {
    e.posture = postures[i];
    if (postures[i] === 'move') e.route = [e.hex]; // keeps the moving posture; contact blocks the move
  });
  return w;
}

const pair = (rows: string[], seed: number, durationS: number, aToe = ENEMY, gToe = ENEMY, tickS = 60): Scenario =>
  tinyScenario({ rows, seed, tickS, durationS, forces: [force('a', 1, aToe), force('g', 1, gToe, 1)] });

/** Two companies holding in one hex, formed into the firing line (the m0 calibration reference is two DEPLOYED companies). */
const duel = (rows: string, seed = 1, tickS = 60, durationS = 4 * H, aToe = ENEMY, gToe = ENEMY): World => {
  const w = inOneHex(pair([rows], seed, durationS, aToe, gToe, tickS), ['hold', 'hold']);
  for (const e of w.elements) e.compressionMm = footprintLineFrontageMm(present(e));
  return w;
};

/** Advance to a clock in seconds (stops early if the scenario ends). */
function runUntil(w: World, clock: number): void {
  while (!w.over && w.clock < clock) step(w);
}

/** Pin an element completely: every man suppressed, effectiveness zero. */
function pin(e: Element): void {
  e.suppressionX1E6 = present(e) * FX;
}

/** The analytic expectation of this step's losses from the pre-step state: reference rate × quality × aim over targets, divided by resistance. */
function expectedLosses(w: World, dt: number): number[] {
  return w.elements.map((e) => {
    let targets = 0;
    for (const x of w.elements) if (x.side === e.side && x.hex === e.hex) targets += present(x);
    let perHour = 0;
    for (const f of w.elements) {
      if (f.side === e.side || f.hex !== e.hex) continue;
      const skill = meanMarksmanshipX100(w, f) / (50 * 100);
      perHour += (REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 1e6) * REFERENCE_COMPANY.men * (qualityX1E6(f) / 1e6) * skill * (present(e) / targets);
    }
    return ((perHour * dt) / H) / (resistPermille(w, e) / 1000);
  });
}

describe('clusters (A2)', () => {
  it('are the hexes that hold both sides, and only while both still have men', () => {
    const w = buildWorld(
      tinyScenario({
        forces: [force('a', 4, COMPANY), force('b', 0, COMPANY), force('g', 4, toe(30), 1), force('h', 8, toe(30), 1)],
      }),
    );
    assert.deepEqual(findClusters(w), [4]);
    assert.deepEqual(elementsInHex(w, 4).map((e) => e.id), [0, 2]);
    w.elements[0].casualtyCount = w.elements[0].roster;
    assert.deepEqual(findClusters(w), [], 'a destroyed element leaves no cluster');
  });

  it('report contact once per hex and the end of the engagement when a side leaves', () => {
    const w = duel('...');
    step(w);
    step(w);
    assert.equal(eventsOf(w, 'Contact').length, 1);
    assert.deepEqual(eventsOf(w, 'Contact')[0].eids, [0, 1]);
    w.elements[1].hex = 2; // moved by hand only to test the bookkeeping
    step(w);
    assert.deepEqual(eventsOf(w, 'EngagementEnd').map((e) => e.hex), [1]);
    assert.deepEqual(w.contactHexes, []);
  });
});

describe('the reference duel (calibration)', () => {
  it('is calibrated on the rifles the company can actually serve', () => {
    assert.equal(REFERENCE_COMPANY.men, 110);
    assert.equal(REFERENCE_RIFLES_SERVED, 70, '82 men carry rifles, but 12 of them are busy crewing the LMGs');
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY)] }));
    const e = w.elements[0];
    assert.equal(e.counts.rifle, 82);
    assert.deepEqual(servedWeapons(e), { rifle: 70, smg: 16, lmg: 12, hmg: 0 });
    // rounds per contact-hour: 70 rifles × 3, 16 PPSh × 50, 12 DP × 93.7
    const roundsPerHour = (70 * WEAPONS.rifle.roundsPerHourX1E6 + 16 * WEAPONS.smg.roundsPerHourX1E6 + 12 * WEAPONS.lmg.roundsPerHourX1E6) / 1e6;
    assert.equal(Math.round(roundsPerHour * 10), 21344);
    const perHour = roundsPerHour * (CASUALTIES_PER_ROUND_X1E6 / 1e6);
    assert.ok(Math.abs(perHour / REFERENCE_COMPANY.men - REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 1e6) < 0.0001, `${perHour} per hour`);
    // A4 parameter: casualties per labour-hour on an unprotected target (moving, open ground)
    e.posture = 'move';
    const rate = inflictPerLaborHourX1E6(w, e);
    const skill = meanMarksmanshipX100(w, e) / 5000;
    assert.ok(Math.abs(rate - REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 * skill) / REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 < 0.0005, `${rate}`);
    // Half the men, all the weapons: the Leontief rule keeps the automatic weapons served, so the
    // capital behind each man has doubled and with it his output (firepower sits in the weapons).
    e.casualtyCount = 55;
    assert.deepEqual(servedWeapons(e), { rifle: 15, smg: 16, lmg: 12, hmg: 0 });
    assert.ok(inflictPerLaborHourX1E6(w, e) > 1.8 * rate && inflictPerLaborHourX1E6(w, e) < 1.9 * rate, `${inflictPerLaborHourX1E6(w, e) / rate}`);
  });

  it('settles at two fifths suppressed with a one-hour time constant', () => {
    const w = inOneHex(pair(['...'], 1, 4 * H), ['move', 'move']);
    run(w, 30);
    assert.ok(supMen(w.elements[0]) > 10.5 && supMen(w.elements[0]) < 14.2, `30 min: ${supMen(w.elements[0])}`);
    assert.ok(Math.abs(supMen(w.elements[0]) - supMen(w.elements[1])) < 0.5, 'both sides alike');
    run(w, 30);
    assert.ok(supMen(w.elements[0]) > 18 && supMen(w.elements[0]) < 24.2, `60 min: ${supMen(w.elements[0])}`);
    run(w, 120);
    assert.ok(supMen(w.elements[0]) > 31 && supMen(w.elements[0]) < 42.1, `180 min: ${supMen(w.elements[0])}`);
    assert.equal(eventsOf(w, 'ElementIneffective').length, 0, 'an equal duel does not carry the hex');
  });

  it('costs each side about 2 % of strength per contact hour in the open', () => {
    for (const seed of [1, 2, 3]) {
      const w = inOneHex(pair(['...'], seed, 10 * H), ['move', 'move']);
      runUntil(w, 10 * H);
      for (const e of w.elements) {
        const pctDay = (100 * e.casualtyCount) / e.roster;
        // inside the Dupuy bracket and under its 21.6 %/day ceiling: labour quality sags and the
        // PPSh drums run dry at 4.3 h, which takes a third of the volume of fire with them
        assert.ok(pctDay > 8 && pctDay <= 21.6, `seed ${seed} ${e.id}: ${pctDay.toFixed(1)} % over ten hours`);
      }
    }
  });

  it('cover lowers the suppression a unit settles at', () => {
    const open = (postures: Posture[]): number => {
      const w = inOneHex(pair(['...'], 1, H), postures);
      run(w, 60);
      return supMen(w.elements[0]);
    };
    const moving = open(['move', 'move']);
    const holding = open(['hold', 'hold']);
    assert.ok(holding < moving, `holding ${holding} < moving ${moving}`);
    const field = duel('...');
    assert.equal(resistPermille(field, field.elements[0]), 1200, 'holding in the open');
    const village = duel('.v.');
    run(village, 60);
    assert.ok(supMen(village.elements[0]) < holding, `village ${supMen(village.elements[0])} < open ${holding}`);
    assert.equal(resistPermille(village, village.elements[0]), 1380, 'holding in a village: 1150 × 1200 / 1000');
  });

  it('draws casualties that match the analytic expectation over many seeds', () => {
    const seeds = 100;
    let expected = 0;
    let realised = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const w = duel('...', seed, 60, H);
      for (let t = 0; t < 60; t++) {
        for (const x of expectedLosses(w, 60)) expected += x;
        step(w);
      }
      realised += sideLosses(w, 0) + sideLosses(w, 1);
    }
    // Bernoulli draws: the count's standard deviation is at most sqrt(expected).
    const z = Math.abs(realised - expected) / Math.sqrt(expected);
    assert.ok(z < 4, `realised ${realised} vs expected ${expected.toFixed(1)} (z = ${z.toFixed(2)})`);
    assert.ok(expected / (2 * seeds) > 1.7 && expected / (2 * seeds) < 1.95, `${(expected / (2 * seeds)).toFixed(2)} men per company per hour holding`);
  });

  it('turns fire into suppression by the volume and into casualties by the aim', () => {
    const w = duel('...');
    const a = w.elements[0];
    const g = w.elements[1];
    step(w);
    const minutes = 1;
    const rounds = (a.lastVolumeX1E6 / 1e6) * (60 / minutes); // rounds per hour
    const R = resistPermille(w, g) / 1000;
    const expectSup = ((rounds * (SUPPRESSION_PER_ROUND_X1E6 / 1e6) * (minutes / 60)) / R) * 1;
    assert.ok(Math.abs(supMen(g) - expectSup) / expectSup < 0.02, `suppression ${supMen(g)} vs ${expectSup}`);
    const skill = meanMarksmanshipX100(w, a) / 5000;
    const expectCas = (rounds * (CASUALTIES_PER_ROUND_X1E6 / 1e6) * skill * (qualityX1E6(a) / 1e6) * (minutes / 60)) / R;
    assert.ok(expectCas > 0.032 && expectCas < 0.036, `expected casualties on the enemy in the first minute: ${expectCas}`);
  });
});

describe('an assault that is enough, and one that is not', () => {
  function village(seed: number, durationS: number, attackers: number): World {
    const forces = [force('a', 2, COMPANY), force('g', 2, ENEMY, 1, { rallyHex: 3 })];
    if (attackers === 2) forces.splice(1, 0, force('b', 2, COMPANY));
    return inOneHex(tinyScenario({ rows: ['..v..'], seed, durationS, forces }), forces.map(() => 'hold') as Posture[]);
  }

  it('two companies drive one company out of a village in about five and a half hours', () => {
    for (const seed of [1, 2]) {
      const w = village(seed, 9 * H, 2);
      runUntil(w, 9 * H);
      const out = eventsOf(w, 'ElementIneffective')[0];
      assert.ok(out, 'the defender gives up the hex');
      assert.ok(out.clock > 4 * H && out.clock < 7.5 * H, `seed ${seed}: yielded at ${(out.clock / H).toFixed(2)} h`);
      assert.equal(eventsOf(w, 'ElementIneffective').length, 1, 'and does not come back into the fight');
      assert.equal(w.elements[2].hex, 3, 'withdrawn to the hex toward its rally point');
      assert.deepEqual(elementsInHex(w, 2).map((e) => e.id), [0, 1], 'the hex changed hands');
      const worst = Math.max(w.elements[0].casualtyCount, w.elements[1].casualtyCount);
      assert.ok(w.elements[2].casualtyCount >= 3 * worst, `seed ${seed}: losses RKKA ${sideLosses(w, 0)} / Wehrmacht ${sideLosses(w, 1)}`);
    }
  });

  it('keeps a broken unit out of the fight while the fire is on it, then returns it to control', () => {
    const w = village(1, 12 * H, 2);
    runUntil(w, 12 * H);
    const out = eventsOf(w, 'ElementIneffective')[0];
    const rallied = eventsOf(w, 'ElementRallied')[0];
    assert.ok(rallied, 'rallied once the fire lifted');
    const quiet = (rallied.clock - out.clock) / 60;
    // out of contact the rally comes as soon as a man can act (Order 227: 93 %
    // returned at once), so what the quiet time measures is the flight itself
    assert.ok(quiet > 5 && quiet < 60, `${quiet.toFixed(0)} minutes from yielding to rallying`);
    const e = w.elements[2];
    assert.equal(e.ineffective, false);
    assert.equal(e.posture, 'hold');
    assert.equal(eventsOf(w, 'ElementRallied').length, 1);
  });

  it('one company against one in a village is a stalemate', () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = duel('.v.', seed, 60, 4 * H);
      runUntil(w, 4 * H);
      assert.equal(eventsOf(w, 'ElementIneffective').length, 0, `seed ${seed}`);
      for (const e of w.elements) assert.ok(e.casualtyCount <= 12, `seed ${seed} ${e.id}: ${e.casualtyCount} lost in four hours`);
      assert.ok(supMen(w.elements[0]) > 24 && supMen(w.elements[0]) < 34, `seed ${seed}: settled suppression ${supMen(w.elements[0])}`);
    }
  });
});

describe('ammunition (A7 carried load, A14 process fallback)', () => {
  const smgHours = WEAPONS.smg.carriedRounds / (WEAPONS.smg.roundsPerHourX1E6 / 1e6); // 213 rounds at 50 per hour
  const rifleHourly = 70 * WEAPONS.rifle.roundsPerHourX1E6 + 12 * WEAPONS.lmg.roundsPerHourX1E6; // X1E6 rounds per hour
  const carried = 82 * WEAPONS.rifle.carriedRounds + 12 * WEAPONS.lmg.carriedRounds; // rounds, rifle-calibre pool

  it('runs the pistol-calibre pool dry first and says so once', () => {
    assert.ok(smgHours > 4.2 && smgHours < 4.3, `${smgHours}`);
    const w = duel('...', 1, 60, 6 * H);
    runUntil(w, 3 * H);
    assert.equal(eventsOf(w, 'Shortage').length, 0);
    runUntil(w, 5 * H);
    for (const e of w.elements) {
      assert.equal(e.smgRoundsX1E6, 0);
      assert.equal(e.melee, false, 'rifle-calibre fire continues');
      assert.ok(e.rifleRoundsX1E6 > 0);
    }
    assert.deepEqual(
      eventsOf(w, 'Shortage').map((e) => [e.eid, e.reason]),
      [
        [0, 'pistol-calibre rounds'],
        [1, 'pistol-calibre rounds'],
      ],
    );
  });

  it('falls back to melee when the rifle-calibre pool is spent, without going negative', () => {
    const w = duel('...');
    const a = w.elements[0];
    const g = w.elements[1];
    a.rifleRoundsX1E6 = 1; // one round left
    step(w);
    assert.equal(a.rifleRoundsX1E6, 0, 'the last round is used up');
    assert.equal(a.melee, true);
    assert.equal(eventsOf(w, 'MeleeFallback').length, 1);
    assert.deepEqual(eventsOf(w, 'Shortage').map((e) => e.reason), ['rifle-calibre rounds']);
    assert.equal(resistPermille(w, a), 800, 'assaulting exposes the unit: 1200 / 1.5');
    // melee output is a tenth of the ammunition-fired process: far less suppression lands on the enemy
    // rifle-calibre output is a tenth of what the process would ask for; the SMG pool keeps firing as before
    const meleeRounds = 0.1 * (rifleHourly / 1e6 / 60) + 16 * (WEAPONS.smg.roundsPerHourX1E6 / 1e6) / 60;
    const expectGain = ((meleeRounds * (SUPPRESSION_PER_ROUND_X1E6 / 1e6)) / 1.2) * 1;
    assert.ok(Math.abs(supMen(g) - expectGain) / expectGain < 0.02, `suppression from one minute of melee fire: ${supMen(g).toFixed(4)} vs ${expectGain.toFixed(4)}`);
    const firing = (((rifleHourly / 1e6 + 800) / 60) * (SUPPRESSION_PER_ROUND_X1E6 / 1e6) / 1.2) * 1;
    assert.ok(supMen(g) < firing / 2, `melee ${supMen(g).toFixed(3)} against ${firing.toFixed(3)} man-equivalents a minute when firing`);
    for (let t = 0; t < 30; t++) step(w);
    assert.equal(a.rifleRoundsX1E6, 0);
    assert.ok(a.smgRoundsX1E6 >= 0);
    assert.equal(eventsOf(w, 'MeleeFallback').length, 1, 'reported on entering the process, not every tick');
    assert.equal(eventsOf(w, 'Shortage').length, 1);
  });

  it('consumes the hourly need exactly, whatever the tick', () => {
    assert.equal(carried, 13224);
    for (const tickS of [30, 60, 120, 600]) {
      const w = duel('...', 7, tickS, 2 * H);
      assert.equal(w.elements[0].rifleRoundsX1E6, carried * FX);
      runUntil(w, H);
      const fired: number = carried - w.elements[0].rifleRoundsX1E6 / 1e6;
      // men lost during the hour take their weapons' rounds with them: about 3 rounds per rifleman
      assert.ok(Math.abs(fired - rifleHourly / 1e6) < 12, `tick ${tickS}: fired ${fired} in an hour`);
      const smgLeft = w.elements[0].smgRoundsX1E6 / 1e6;
      assert.ok(Math.abs(smgLeft - (16 * 213 - 800)) < 1, `tick ${tickS}: SMG rounds left ${smgLeft}`);
    }
  });
});

describe('who can fire', () => {
  it('serves crew-served weapons first, then sub-machine guns, then rifles (Leontief on labour)', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 1, { ...COMPANY, hmg: 2 })] }));
    const e = w.elements[0];
    assert.equal(WEAPONS.lmg.crew, 2);
    assert.equal(present(e), 114);
    assert.deepEqual(servedWeapons(e), { rifle: 70, smg: 16, lmg: 12, hmg: 2 });
    e.casualtyCount = e.roster - 30;
    assert.deepEqual(servedWeapons(e), { rifle: 0, smg: 2, lmg: 12, hmg: 2 }, '30 men: all crew, two SMGs, no riflemen');
    e.casualtyCount = e.roster - 20;
    assert.deepEqual(servedWeapons(e), { rifle: 0, smg: 0, lmg: 10, hmg: 0 });
    e.casualtyCount = e.roster;
    assert.deepEqual(servedWeapons(e), { rifle: 0, smg: 0, lmg: 0, hmg: 0 });
  });

  it('a combat-ineffective element produces no output and burns no ammunition', () => {
    const w = duel('...');
    const a = w.elements[0];
    const g = w.elements[1];
    g.posture = 'yield'; // already yielded, so this step only measures its factory
    pin(g);
    const ammo = g.rifleRoundsX1E6;
    step(w);
    assert.equal(g.lastVolumeX1E6, 0);
    assert.equal(g.rifleRoundsX1E6, ammo);
    assert.equal(a.suppressionX1E6, 0, 'the enemy receives nothing');
    assert.ok(eventsOf(w, 'Loss').length >= 0 && eventsOf(w, 'Loss').every((x) => x.eid === 1), 'only the pinned unit can lose men');
    assert.ok(g.suppressionX1E6 >= present(g) * FX, 'nothing recovered either');
  });

  it('marksmanship scales aimed fire, not the volume of suppression', () => {
    const shot = (marksmanship: number): World => duel('...', 1, 60, H, { ...ENEMY, marksmanship }, ENEMY);
    const keen = shot(70);
    const poor = shot(30);
    step(keen);
    step(poor);
    assert.equal(keen.elements[1].suppressionX1E6, poor.elements[1].suppressionX1E6, 'area fire does not need aim');
    const keenRate = keen.elements[0].lastInflictPerLaborHourX1E6;
    const poorRate = poor.elements[0].lastInflictPerLaborHourX1E6;
    const keenSkill = meanMarksmanshipX100(keen, keen.elements[0]) / 5000;
    const poorSkill = meanMarksmanshipX100(poor, poor.elements[0]) / 5000;
    assert.ok(Math.abs(keenRate / poorRate - keenSkill / poorSkill) / (keenSkill / poorSkill) < 0.01, `${keenRate} / ${poorRate}`);
  });

  it('selects casualties soldier by soldier (A11)', () => {
    const w = duel('...', 3, 60, 3 * H);
    runUntil(w, 3 * H);
    const losses = eventsOf(w, 'Loss');
    assert.ok(losses.length > 5, `${losses.length} losses`);
    const s = w.soldiers;
    for (const e of w.elements) {
      const mine = losses.filter((x) => x.eid === e.id);
      assert.equal(mine.length, e.casualtyCount);
      assert.equal(new Set(mine.map((x) => x.soldier)).size, mine.length, 'a soldier is lost once');
      let dead = 0;
      for (let i = e.soldierFirst; i < e.soldierLast; i++) {
        assert.equal(s.element[i], e.id);
        if (s.status[i] === 1) dead++;
        else assert.equal(s.status[i], 0);
      }
      assert.equal(dead, e.casualtyCount);
      assert.equal(present(e), e.roster - dead);
      for (const x of mine) {
        const idx = x.soldier ?? -1;
        assert.ok(idx >= e.soldierFirst && idx < e.soldierLast, 'lost from own roster');
        assert.equal(s.status[idx], 1);
      }
    }
  });
});

describe('yielding a hex (A6)', () => {
  /* 5 columns, 2 rows:   row 0:  0  1  2  3  4
   *                       row 1:  5  6  7  8  9      (odd rows shifted half a hex east)
   * Neighbours of hex 7, in the engine's fixed order: E 8, W 6, NE 3, NW 2. */
  function pocket(rallyHex: number, enemyHexes: number[]): World {
    return buildWorld(
      tinyScenario({
        rows: ['.....', '.....'],
        forces: [force('a', 7, COMPANY, 0, { rallyHex }), ...enemyHexes.map((h, i) => force(`g${i}`, h, toe(20), 1))],
      }),
    );
  }

  it('withdraws one hex toward the rally point, avoiding the enemy', () => {
    const w = pocket(0, [3]);
    const e = w.elements[0];
    pin(e);
    yieldHex(w, e);
    assert.equal(e.posture, 'yield');
    assert.equal(e.ineffective, true);
    assert.deepEqual(e.route, [6], 'west and north-west are both two steps from hex 0: first in order wins');
    const ev = eventsOf(w, 'ElementIneffective')[0];
    assert.deepEqual([ev.eid, ev.hex, ev.to], [0, 7, 6]);
    const w2 = pocket(0, [3, 6]);
    yieldHex(w2, w2.elements[0]);
    assert.deepEqual(w2.elements[0].route, [2], 'the enemy in the west: north-west it is');
    assert.equal(exitToward(w2, w2.elements[0], occupancyMasks(w2)), 2);
    const w3 = pocket(4, []);
    assert.equal(exitToward(w3, w3.elements[0], occupancyMasks(w3)), 8, 'rally point in the north-east: east and north-east tie, first in order wins');
  });

  it('stays pinned when every way out is held, says it once, and leaves as soon as a way opens', () => {
    const w = pocket(0, [7, 8, 6, 3, 2]); // g0 shares the hex; the rest hold the exits
    const e = w.elements[0];
    pin(e);
    yieldHex(w, e);
    assert.equal(e.posture, 'ineffective');
    assert.deepEqual(e.route, []);
    assert.deepEqual(eventsOf(w, 'ElementIneffective').map((x) => x.to), [undefined], 'out of the fight, nowhere to go');
    assert.equal(eventsOf(w, 'YieldBlocked').length, 1);
    step(w);
    assert.equal(eventsOf(w, 'YieldBlocked').length, 1, 'not re-announced every step');
    assert.equal(e.posture, 'ineffective');
    w.elements[2].casualtyCount = w.elements[2].roster; // the unit holding hex 8 is destroyed
    step(w);
    assert.equal(e.posture, 'yield');
    assert.deepEqual(e.route, [8]);
    assert.deepEqual(eventsOf(w, 'Withdrawal').map((x) => [x.eid, x.hex, x.to]), [[0, 7, 8]]);
    assert.equal(eventsOf(w, 'ElementIneffective').length, 1, 'it collapsed once');
  });

  it('re-channels a withdrawal whose target the enemy has walked into', () => {
    const w = pocket(0, [7, 3, 2, 5]);
    const e = w.elements[0];
    pin(e);
    yieldHex(w, e);
    assert.deepEqual(e.route, [6]);
    w.elements[4].hex = 6; // the enemy moves into the hex being withdrawn to
    step(w);
    assert.equal(e.posture, 'yield');
    assert.deepEqual(e.route, [8], 'a new way out, away from the enemy');
    assert.deepEqual(eventsOf(w, 'Withdrawal').map((x) => x.to), [8]);
    assert.equal(eventsOf(w, 'ElementIneffective').length, 1);
  });
});

describe('recovery', () => {
  function alone(): World {
    return buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY)] }));
  }

  it('halves the suppression of a unit under half strength every hour', () => {
    const w = alone();
    const e = w.elements[0];
    e.suppressionX1E6 = 40 * FX;
    for (let i = 0; i < 60; i++) recoveryPhase(w, 60);
    assert.ok(Math.abs(supMen(e) - 20) < 0.3, `${supMen(e)}`);
    for (let i = 0; i < 60; i++) recoveryPhase(w, 60);
    assert.ok(Math.abs(supMen(e) - 10) < 0.3, `${supMen(e)}`);
  });

  it('counts whole minutes, so the cadence does not change the result', () => {
    const after = (dt: number): number => {
      const w = alone();
      w.elements[0].suppressionX1E6 = 60 * FX;
      for (let t = 0; t < 7 * H; t += dt) recoveryPhase(w, dt); // 7 h is a whole number of every cadence below
      return w.elements[0].suppressionX1E6;
    };
    for (const dt of [1, 7, 20, 45, 60, 300, 420, 900]) assert.equal(after(dt), after(60), `cadence ${dt} s`);
  });

  it('brings a fully pinned unit back to control within minutes, once out of contact', () => {
    const w = alone();
    const e = w.elements[0];
    pin(e);
    e.posture = 'ineffective';
    e.ineffective = true;
    let minutes = 0;
    while (e.ineffective && minutes < 400) {
      recoveryPhase(w, 60);
      minutes++;
    }
    assert.equal(e.ineffective, false, 'rallied');
    assert.equal(e.posture, 'hold');
    assert.equal(eventsOf(w, 'ElementRallied').length, 1);
    // out of contact the hysteresis is one man able to act (the Order 227 ledger:
    // 93 % of detained men went straight back to their units), so the rally is
    // minutes, not the old two-and-a-half-hour half-strength wait
    assert.ok(minutes >= 2 && minutes <= 8, `rallied after ${minutes} minutes`);
    assert.ok(effectivePct(e) > 0 && effectivePct(e) < 5, `effectiveness at rally ${effectivePct(e)} %`);
  });

  it('does not rally a unit still in contact before a quarter of it can act', () => {
    const w = alone();
    const e = w.elements[0];
    e.suppressionX1E6 = 100 * FX; // 10 of 110 men able to act, under a quarter
    e.posture = 'ineffective';
    e.ineffective = true;
    // still in contact: the fire is on it, it rises only past a quarter strength
    w.contactHexes.push(e.hex);
    let minutes = 0;
    while (e.ineffective && minutes < 240) {
      recoveryPhase(w, 60);
      minutes++;
    }
    assert.ok(minutes >= 20 && minutes <= 60, `rallied after ${minutes} minutes in contact`);
    assert.ok(effectivePct(e) >= 25 && effectivePct(e) < 35, `${effectivePct(e)} % at rally`);
  });
});

describe('the labour budget (factory.ts): a head marches or it fights', () => {
  /** Rounds fired in one 60 s step by the weapons that `heads` men serve (X1E6). */
  const roundsOf = (e: Element, heads: number): number => {
    const s = servedWeapons(e, heads);
    return Math.floor((s.rifle * WEAPONS.rifle.roundsPerHourX1E6 + s.smg * WEAPONS.smg.roundsPerHourX1E6 + s.lmg * WEAPONS.lmg.roundsPerHourX1E6) / 60);
  };

  it('does not split an element on the defensive: holding in contact, everyone fires', () => {
    const w = duel('...');
    const heads = w.elements.map(present);
    step(w);
    for (const e of w.elements) {
      assert.equal(e.lastFightHeads, heads[e.id]);
      assert.equal(e.lastMarchHeads, 0);
      assert.ok(Math.abs(e.lastVolumeX1E6 - roundsOf(e, heads[e.id])) <= 1, `${e.lastVolumeX1E6} against ${roundsOf(e, heads[e.id])}`);
    }
  });

  it('fires with its arrived share while it deploys, and with everyone once the line is formed (M1.1d)', () => {
    const w = inOneHex(pair(['....'], 1, 4 * H), ['move', 'hold']);
    const [a, g] = w.elements;
    step(w);
    // fresh contact: the ambush penalty — every head deploying, nobody fires yet
    assert.equal(a.lastMarchHeads, 110);
    assert.equal(a.lastFightHeads, 0);
    assert.equal(a.lastVolumeX1E6, 0);
    assert.equal(g.lastFightHeads, 0, 'the defender is a blob too: it deploys before it fights');
    // the ramp: the arrived share fights, growing each sub-step
    step(w);
    assert.equal(a.lastMarchHeads, 77);
    assert.equal(a.lastFightHeads, 33);
    assert.deepEqual(servedWeapons(a, 33), { rifle: 0, smg: 9, lmg: 12, hmg: 0 }, 'the crew-served guns are staffed first out of the arrived share');
    assert.equal(g.lastFightHeads, 33);
    // the walk to the line of contact ends in the stalled fire fight with everyone
    runUntil(w, 30 * 60);
    assert.equal(a.bankedMm, contactLineMm());
    assert.equal(a.lastMarchHeads, 0);
    const attackers = present(a);
    assert.equal(a.lastFightHeads, attackers, 'a stalled assault is a fire fight');
    assert.ok(Math.abs(a.lastVolumeX1E6 - roundsOf(a, attackers)) <= 1, `blocked: ${a.lastVolumeX1E6} against ${roundsOf(a, attackers)}`);
  });

  it('fires with nobody in the step it walks into contact', () => {
    const w = walksIntoContact();
    const [a, g] = w.elements;
    assert.equal(a.lastFightHeads, 0);
    assert.equal(a.lastVolumeX1E6, 0);
    assert.equal(g.suppressionX1E6, 0, 'the company laid no fire while its men were marching');
    assert.ok(a.suppressionX1E6 > 0, 'and received the platoon\'s fire as it came in');
  });

  it('a withdrawing element fires with nobody, even with men still able to act', () => {
    const w = walksIntoContact();
    const [a, g] = w.elements;
    g.suppressionX1E6 = 15 * FX; // half the platoon pinned, half still able to act
    const onA = a.suppressionX1E6;
    const ammo = g.rifleRoundsX1E6;
    yieldHex(w, g);
    assert.equal(g.posture, 'yield');
    step(w);
    assert.equal(g.lastFightHeads, 0);
    assert.equal(g.lastMarchHeads, 30);
    assert.equal(g.lastVolumeX1E6, 0);
    assert.equal(g.rifleRoundsX1E6, ammo, 'nothing fired, nothing burnt');
    assert.equal(g.lastMarchHeads, 30);
    // distance is a ledger: banked plus what the current leg has earned since it started
    const covered = g.bankedMm + Math.floor((g.legSpeedMmPerH * (w.clock - g.legStartClock)) / 3600);
    assert.ok(covered > 0 && covered < HEX_STEP_MM, `on its way out: ${covered} mm of ${HEX_STEP_MM}`);
    assert.ok(a.suppressionX1E6 < onA, 'nothing landed on the company: what it had is only recovering');
  });
});

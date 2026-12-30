/**
 * The researched table (A13) and the engine constants derived from it: every number
 * asserted here is re-derived from the table with plain arithmetic, independently of
 * the code under test.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CONSTANTS, SOURCES } from '../src/data/normsTable.ts';
import {
  CASUALTIES_PER_ROUND_X1E6,
  DESIGN,
  HEX_EDGE_MM,
  HEX_STEP_MM,
  INF_MARCH_MM_PER_H,
  LN2_X1E6,
  ORDER_RUNNER_MM_PER_H,
  REFERENCE_COMPANY,
  REFERENCE_RIFLES_SERVED,
  REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6,
  REFERENCE_DUEL_SUPPRESSION_X1E6,
  REFERENCE_VOLUME_TENTHS_PER_HOUR,
  SUPPRESSION_DECAY_PER_MIN_X1E6,
  SUPPRESSION_PER_ROUND_X1E6,
  WEAPONS,
  norm,
  validateNorms,
} from '../src/data/norms.ts';

const ROUNDS_PER_DAY = { rifle: 30, smg: 500, lmg: 937, hmg: 1875 }; // selected table values

describe('norms table (A13: provenance kept, divergent candidates kept)', () => {
  it('passes its structural validation', () => {
    assert.deepEqual(validateNorms(), []);
    assert.ok(CONSTANTS.length >= 50);
    assert.equal(new Set(CONSTANTS.map((c) => c.id)).size, CONSTANTS.length, 'ids are unique');
    assert.equal(new Set(SOURCES.map((s) => s.id)).size, SOURCES.length, 'source ids are unique');
  });

  it('registers every source a candidate cites, with an access state and a reliability class', () => {
    for (const s of SOURCES) {
      assert.ok(s.title.length > 10, `${s.id} has a title`);
      assert.ok(['retrieved', 'snippet-only', 'identified-blocked'].includes(s.access), `${s.id} access`);
      assert.ok(['primary', 'secondary', 'tertiary'].includes(s.reliability), `${s.id} reliability`);
      if (s.id !== 'DESIGN') assert.match(s.url ?? '', /^https?:\/\//, `${s.id} has a URL`);
    }
    // sources that were identified but could not be opened are marked as such, not silently dropped
    const blocked = SOURCES.filter((s) => s.access === 'identified-blocked').map((s) => s.id);
    assert.ok(blocked.includes('HUGGINS') && blocked.includes('VIET_SUPPRESS'), 'suppression studies are flagged blocked');
  });

  it('keeps the divergent candidates next to the selected value', () => {
    const values = (id: string): string[] => [...new Set(normEntryCandidates(id))].map(String);
    assert.deepEqual(values('RIFLE_ROUNDS_PER_INTENSE_DAY'), ['12', '40', '30']);
    assert.deepEqual(values('LMG_DP_ROUNDS_PER_INTENSE_DAY'), ['375', '1250', '937']);
    assert.deepEqual(values('HMG_MAXIM_ROUNDS_PER_INTENSE_DAY'), ['750', '2500', '1875']);
    assert.deepEqual(values('WWII_DIV_ENGAGEMENT_CASUALTIES_PCT_DAY'), ['1', '2', '2.5', '3']);
    assert.deepEqual(values('ROUNDS_PER_HIT_WW2_CONTEXT'), ['10000', '50000']);
    assert.deepEqual(values('CONTACT_HOURS_PER_INTENSE_DAY'), ['8', '10', '12']);
    assert.deepEqual(values('WATER_DRINKING_L_DAY'), ['5.5', '9', '10']);
  });

  it('selects a candidate value or a documented midpoint inside the candidate range', () => {
    for (const c of CONSTANTS) {
      if (c.id === 'WATER_DRINKING_L_DAY') continue; // the documented exception, asserted below
      const vals = c.candidates.map((k) => k.value);
      if (vals.includes(c.selected)) continue;
      assert.ok(c.selectionNote, `${c.id}: a selected value outside the candidates needs a selection note`);
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      assert.ok(c.selected >= lo - 0.26 && c.selected <= hi + 0.26, `${c.id}: ${c.selected} is inside [${lo}, ${hi}] or its midpoint`);
    }
    // the one deliberate step outside the sourced range is written down
    const water = CONSTANTS.find((c) => c.id === 'WATER_DRINKING_L_DAY')!;
    assert.equal(water.selected, 4);
    assert.match(water.selectionNote ?? '', /divergence flagged, TUNE/);
  });

  it('resolves the values the simulation reads', () => {
    assert.equal(norm('INF_MARCH_DAY_KMH'), 4); // BU-42 п.816
    assert.equal(norm('ORDER_SPEED_FOOT_KMH'), 4); // derived from the same paragraph
    assert.equal(norm('SMALL_UNIT_DEFENDER_MAX_PCT_DAY'), 21.6); // Dupuy QJM tag
    assert.equal(norm('CONTACT_HOURS_PER_INTENSE_DAY'), 10);
    assert.equal(norm('SUPPRESSION_DECAY_HALFLIFE_H'), 1);
    assert.throws(() => norm('NO_SUCH_NORM'));
  });
});

/** The candidate values of one constant, by id; fails the test when the id is unknown. */
function normEntryCandidates(id: string): number[] {
  return (CONSTANTS.find((c) => c.id === id) ?? assert.fail(`no constant ${id}`)).candidates.map((k) => k.value);
}

describe('space and march constants', () => {
  it('hex step is sqrt(3) × edge, to the millimetre', () => {
    assert.equal(HEX_EDGE_MM, 250000);
    assert.ok(HEX_STEP_MM > 0 && Number.isInteger(HEX_STEP_MM));
    assert.ok(Math.abs(HEX_STEP_MM - Math.sqrt(3) * HEX_EDGE_MM) < 1, `${HEX_STEP_MM} vs ${Math.sqrt(3) * HEX_EDGE_MM}`);
  });

  it('BU-42 march speed is stored per hour in millimetres', () => {
    assert.equal(INF_MARCH_MM_PER_H, 4000000);
    assert.equal(ORDER_RUNNER_MM_PER_H, 4000000);
    // one hex of 250 m edge takes 6.5 minutes at 4 km/h
    const secondsPerHex = HEX_STEP_MM / (INF_MARCH_MM_PER_H / 3600);
    assert.ok(secondsPerHex > 389 && secondsPerHex < 391, `${secondsPerHex}`);
  });
});

describe('combat factory calibration', () => {
  it('reference company: 110 men serve 70 rifles and burn 2134.4 rounds per contact-hour', () => {
    assert.deepEqual(REFERENCE_COMPANY, { men: 110, rifles: 82, smg: 16, lmg: 12 });
    const perHourTenths = (id: number): number => (id * 10) / 10; // rounds/day / 10 contact hours, in tenths
    // the 12 LMG assistants are busy crewing, so of 82 rifle carriers 70 fire (Leontief on labour)
    const served = REFERENCE_COMPANY.men - REFERENCE_COMPANY.smg - REFERENCE_COMPANY.lmg * WEAPONS.lmg.crew;
    assert.equal(REFERENCE_RIFLES_SERVED, served);
    assert.equal(served, 70);
    const expected = served * perHourTenths(ROUNDS_PER_DAY.rifle) + 16 * perHourTenths(ROUNDS_PER_DAY.smg) + 12 * perHourTenths(ROUNDS_PER_DAY.lmg);
    assert.equal(REFERENCE_VOLUME_TENTHS_PER_HOUR, expected);
    assert.equal(REFERENCE_VOLUME_TENTHS_PER_HOUR, 21344);
  });

  it('weapon rates are the per-intense-day norms spread over the contact hours', () => {
    assert.equal(WEAPONS.rifle.roundsPerHourX1E6, 3000000);
    assert.equal(WEAPONS.smg.roundsPerHourX1E6, 50000000);
    assert.equal(WEAPONS.lmg.roundsPerHourX1E6, 93700000);
    assert.equal(WEAPONS.hmg.roundsPerHourX1E6, 187500000);
    for (const k of ['rifle', 'smg', 'lmg', 'hmg'] as const) {
      assert.equal(WEAPONS[k].roundsPerHourX1E6, (ROUNDS_PER_DAY[k] * 1000000) / 10);
    }
    assert.deepEqual([WEAPONS.rifle.crew, WEAPONS.smg.crew, WEAPONS.lmg.crew, WEAPONS.hmg.crew], [1, 1, 2, 2]);
  });

  it('carried loads come from the table', () => {
    assert.equal(WEAPONS.rifle.carriedRounds, 120);
    assert.equal(WEAPONS.lmg.carriedRounds, 6 * 47);
    assert.equal(WEAPONS.smg.carriedRounds, 3 * 71);
    assert.equal(WEAPONS.hmg.carriedRounds, 1500);
    // endurance under intense fire, in contact hours
    assert.equal(WEAPONS.rifle.carriedRounds / 3, 40);
    assert.ok(Math.abs(WEAPONS.lmg.carriedRounds / 93.7 - 3.01) < 0.01);
    assert.ok(Math.abs(WEAPONS.smg.carriedRounds / 50 - 4.26) < 0.01);
  });

  it('target loss rate: the Dupuy small-unit ceiling expressed per contact hour', () => {
    assert.equal(REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6, 21600); // 21.6 %/day ÷ 10 h
    // back to a day of contact: equals the table's SMALL_UNIT_DEFENDER_MAX_PCT_DAY
    assert.equal((REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 1e6) * 100 * 10, norm('SMALL_UNIT_DEFENDER_MAX_PCT_DAY'));
    // the bracket this sits in: 1-3 %/day (division averages) … 21.6 %/day (small units)
    const divisionAvg = CONSTANTS.find((c) => c.id === 'WWII_DIV_ENGAGEMENT_CASUALTIES_PCT_DAY')!.candidates.map((k) => k.value);
    assert.ok(Math.min(...divisionAvg) === 1 && Math.max(...divisionAvg) === 3);
  });

  it('casualties per round reproduces the target rate for the reference company', () => {
    const expected = Math.floor((21600 * 110 * 10) / 21344);
    assert.equal(CASUALTIES_PER_ROUND_X1E6, expected);
    assert.equal(CASUALTIES_PER_ROUND_X1E6, 1113);
    // rounds per casualty implied for aimed fire at marksmanship 50 and full effectiveness
    const roundsPerCasualty = 1 / (CASUALTIES_PER_ROUND_X1E6 / 1e6);
    assert.ok(roundsPerCasualty > 895 && roundsPerCasualty < 905, `${roundsPerCasualty}`);
    // …which is inside the table's context band of 10 000-50 000 rounds per hit only once
    // the share of fire that is aimed is taken into account; the band is context, not the source
    const [lo, hi] = CONSTANTS.find((c) => c.id === 'ROUNDS_PER_HIT_WW2_CONTEXT')!.candidates.map((k) => k.value);
    assert.ok(lo === 10000 && hi === 50000);
  });

  it('suppression per round settles the equal duel at 40 % of strength', () => {
    assert.equal(REFERENCE_DUEL_SUPPRESSION_X1E6, 400000);
    assert.ok(Math.abs(LN2_X1E6 / 1e6 - Math.log(2)) < 1e-6);
    const expected = Math.floor(Math.floor((400000 * LN2_X1E6) / 1e6) * 110 * 10 / 21344);
    assert.equal(SUPPRESSION_PER_ROUND_X1E6, expected);
    assert.equal(SUPPRESSION_PER_ROUND_X1E6, 14288);
    // at the settled point the incoming suppression equals what the half-life removes:
    //   volume × SPR = 0.4 × N × ln 2   (man-equivalents per hour)
    const incoming = (REFERENCE_VOLUME_TENTHS_PER_HOUR / 10) * (SUPPRESSION_PER_ROUND_X1E6 / 1e6);
    const removed = 0.4 * 110 * (LN2_X1E6 / 1e6);
    assert.ok(Math.abs(incoming - removed) < 0.05, `${incoming} vs ${removed}`);
  });

  it('per-minute decay constant is the half-life expressed once per simulated minute', () => {
    assert.equal(norm('SUPPRESSION_DECAY_HALFLIFE_H'), 1);
    const exact = 1 - Math.pow(2, -1 / 60);
    assert.ok(Math.abs(SUPPRESSION_DECAY_PER_MIN_X1E6 / 1e6 - exact) < 5e-7, `${SUPPRESSION_DECAY_PER_MIN_X1E6 / 1e6} vs ${exact}`);
    // applied 60 times, it halves
    let s = 44000000;
    for (let i = 0; i < 60; i++) s = Math.floor((s * (1e6 - SUPPRESSION_DECAY_PER_MIN_X1E6)) / 1e6);
    assert.ok(Math.abs(s / 44000000 - 0.5) < 1e-5, `ratio ${s / 44000000}`);
  });

  it('design rules are all present and in range', () => {
    assert.equal(DESIGN.meleeFracX1E6, 250000); // A14: below 25 % of need → meleeAssault
    assert.ok(DESIGN.meleeOutputX1E6 > 0 && DESIGN.meleeOutputX1E6 < DESIGN.meleeFracX1E6);
    assert.ok(DESIGN.hitCapX1E6 > 0 && DESIGN.hitCapX1E6 <= 1000000);
    assert.equal(DESIGN.combatSubstepMaxS, 60);
    assert.equal(DESIGN.rallyInContactSharePct, 25); // in contact a broken unit rallies at a quarter of strength; out of contact, one man able to act
    assert.equal(DESIGN.yieldSpeedPct, 75);
    // the march factory's labour split in contact (design choices, not sourced):
    // half the heads manoeuvre, up to the middle of the hex the enemy holds
    assert.equal(DESIGN.contactMarchPct, 50);
    assert.equal(DESIGN.contactLineX1E6, 500000);
    assert.ok(DESIGN.contactLineX1E6 > 0 && DESIGN.contactLineX1E6 < 1000000, 'the line of contact lies inside the hex');
    assert.equal(DESIGN.rationsDays, 2);
    assert.equal(DESIGN.waterDays, 1);
    // cover protects: every listed terrain factor is ≥ 1, none is absurd
    for (const [k, v] of Object.entries(DESIGN.terrainResistPermille)) {
      assert.ok(v >= 1000 && v < 2000, `${k} resist ${v}`);
    }
    assert.ok(DESIGN.postureResistPermille.hold > DESIGN.postureResistPermille.move);
    assert.ok(DESIGN.terrainSpeedPct.forest < DESIGN.terrainSpeedPct.open);
  });
});

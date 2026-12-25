/**
 * Facts the engine doc quotes, derived from the engine's own constants and a live run
 * (never typed by hand); writes out/facts.json.
 * Run from the repo root: npm run facts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { buildWorld, contactLineMm, elementSpeedMmPerH, idiv, occupancyMasks, present, step } from '../src/core/index.ts';
import { hourlyNeedX1E6, servedWeapons } from '../src/core/combat.ts';
import { FX } from '../src/core/int.ts';
import {
  CASUALTIES_PER_ROUND_X1E6,
  DESIGN,
  HEX_STEP_MM,
  INF_MARCH_MM_PER_H,
  LN2_X1E6,
  REFERENCE_COMPANY,
  REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6,
  REFERENCE_DUEL_SUPPRESSION_X1E6,
  REFERENCE_RIFLES_SERVED,
  REFERENCE_VOLUME_TENTHS_PER_HOUR,
  SUPPRESSION_DECAY_PER_MIN_X1E6,
  SUPPRESSION_PER_ROUND_X1E6,
  WEAPONS,
  norm,
} from '../src/data/norms.ts';
import { villageScenario } from '../src/scenarios/village.ts';
import { runWithPolicy } from '../src/run/harness.ts';
import { commanderIntent } from '../src/run/script.ts';
import { COMPANY, force, tinyScenario } from '../tests/helpers.ts';

const r = (x: number, d: number): number => Number(x.toFixed(d));
const out: Record<string, unknown> = {};

// --- reference company and its fire ---
out.referenceCompany = REFERENCE_COMPANY;
out.riflesServed = REFERENCE_RIFLES_SERVED;
out.volumeRoundsPerContactHour = REFERENCE_VOLUME_TENTHS_PER_HOUR / 10;
out.volumeRoundsPerManHour = r(REFERENCE_VOLUME_TENTHS_PER_HOUR / 10 / REFERENCE_COMPANY.men, 2);
out.targetPctPerContactHour = REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 10_000;
out.targetPerHourUnprotected = r((REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 1e6) * REFERENCE_COMPANY.men, 3);
out.casualtiesPerRound = CASUALTIES_PER_ROUND_X1E6 / 1e6;
out.roundsPerCasualty = r(1e6 / CASUALTIES_PER_ROUND_X1E6, 1);
out.manEquivalentsSuppressedPerRound = SUPPRESSION_PER_ROUND_X1E6 / 1e6;
out.roundsPerManEquivalent = r(1e6 / SUPPRESSION_PER_ROUND_X1E6, 1);
out.suppressionSettlesAtFraction = REFERENCE_DUEL_SUPPRESSION_X1E6 / 1e6;
out.decayPerMinute = SUPPRESSION_DECAY_PER_MIN_X1E6 / 1e6;
out.decayPerMinuteRecomputed = r(1 - Math.pow(2, -1 / 60), 6);
out.ln2 = LN2_X1E6 / 1e6;

// --- weapons ---
out.weapons = Object.fromEntries(
  Object.entries(WEAPONS).map(([k, w]) => [
    k,
    {
      roundsPerContactHour: w.roundsPerHourX1E6 / 1e6,
      carriedRoundsPerWeapon: w.carriedRounds,
      contactHoursPerWeapon: r(w.carriedRounds / (w.roundsPerHourX1E6 / 1e6), 2),
      crew: w.crew,
    },
  ]),
);

// --- space / time ---
out.hexStepMm = HEX_STEP_MM;
out.hexStepExactMm = r(Math.sqrt(3) * 250000, 2);
out.secondsPerHex = r((HEX_STEP_MM / INF_MARCH_MM_PER_H) * 3600, 2);
out.secondsPerHexForest = r((HEX_STEP_MM / (INF_MARCH_MM_PER_H * 0.6)) * 3600, 1);
out.fourKmHours = r(4_000_000 / INF_MARCH_MM_PER_H, 2);

// --- half-strength company: where the firepower sits ---
const demo = buildWorld(villageScenario());
const company = demo.elements[1];
const full = servedWeapons(company);
const half = servedWeapons({ ...company, casualtyCount: 55, arrived: true });
const vol = (s: ReturnType<typeof servedWeapons>): number => {
  const [a, b] = hourlyNeedX1E6(s);
  return (a + b) / 1e6;
};
const volFull = vol(full);
const volHalf = vol(half);
out.halfStrength = {
  served: half,
  present: present({ ...company, casualtyCount: 55, arrived: true }),
  roundsPerHour: r(volHalf, 1),
  roundsPerManHour: r(volHalf / 55, 2),
  fullCompanyRoundsPerManHour: r(volFull / 110, 2),
  ratioIfOnlyRiflemenAreHit: r((volHalf / 55) / (volFull / 110), 2),
};

// --- the march factory: what one labour-hour of a rifleman delivers, and the labour split in contact ---
{
  const w = buildWorld(tinyScenario({ rows: ['rfv'], forces: [force('a', 0, COMPANY)] }));
  const e = w.elements[0];
  const kmh = (hex: number, suppressedMen: number): number => {
    e.posture = 'move';
    e.route = [hex];
    e.suppressionX1E6 = suppressedMen * FX;
    return r(elementSpeedMmPerH(w, e, occupancyMasks(w)) / 1e6, 4);
  };
  const line = contactLineMm();
  const fireBaseHeads = present(company) - idiv((present(company) * DESIGN.contactMarchPct), 100);
  const fireBase = servedWeapons(company, fireBaseHeads);
  const open = kmh(0, 0);
  const forest = kmh(1, 0);
  const village = kmh(2, 0);
  const pinned = kmh(0, 22);
  e.posture = 'yield'; // a forced withdrawal (A6): every head is leaving, raw heads, no quality
  e.route = [1];
  const withdrawal = r(elementSpeedMmPerH(w, e, occupancyMasks(w)) / 1e6, 4);
  out.marchFactory = {
    normKmPerLabourHour: INF_MARCH_MM_PER_H / 1e6,
    openOrRoadKmPerHour: open,
    forestKmPerHour: forest,
    villageKmPerHour: village,
    openKmPerHourWith20Of110Pinned: pinned,
    withdrawalKmPerHour: withdrawal,
    contactMarchPct: DESIGN.contactMarchPct,
    contactLineMm: line,
    contactLineShareOfHex: r(line / HEX_STEP_MM, 3),
    closingKmPerHourOnOpenGroundAtFullQuality: r((INF_MARCH_MM_PER_H / 1e6) * (DESIGN.contactMarchPct / 100), 4),
    secondsToReachTheLine: r((line / ((INF_MARCH_MM_PER_H * DESIGN.contactMarchPct) / 100)) * 3600, 1),
    secondsLeftOnceTheEnemyGivesWay: r(((HEX_STEP_MM - line) / INF_MARCH_MM_PER_H) * 3600, 1),
    fireBaseHeads,
    fireBase,
    fireBaseShareOfTheVolume: r(vol(fireBase) / volFull, 4),
  };
}

// --- the reference company's ammunition pools at the start of a scenario ---
const [need1, need2] = hourlyNeedX1E6(full);
const riflePool = REFERENCE_COMPANY.rifles * WEAPONS.rifle.carriedRounds + REFERENCE_COMPANY.lmg * WEAPONS.lmg.carriedRounds;
const smgPool = REFERENCE_COMPANY.smg * WEAPONS.smg.carriedRounds;
out.companyPools = {
  rifleCalibreRounds: riflePool,
  pistolCalibreRounds: smgPool,
  contactHoursAtFullNeedRifleCalibre: r(riflePool / (need1 / 1e6), 2),
  contactHoursAtFullNeedPistolCalibre: r(smgPool / (need2 / 1e6), 2),
  smgShareOfTheFireVolume: r(need2 / (need1 + need2), 3),
};

// --- where suppression settles: fire received (ratio × reference volume × SPR / resistance)
//     equals recovery, which is proportional to the suppression while a unit is under half suppressed ---
const balance = (volumeRatio: number, resistance: number): number =>
  r((100 * REFERENCE_DUEL_SUPPRESSION_X1E6 * volumeRatio) / resistance / 1e6, 1);
out.suppressionBalancePctOfStrength = {
  'equal duel, open, both moving (x1.0)': balance(1, 1),
  'equal duel, open, holding (x1.2)': balance(1, 1.2),
  'equal duel, forest or village, holding (x1.38)': balance(1, 1.38),
  'two against one, village, holding (x2 / 1.38)': balance(2, 1.38),
  'three against one, open, moving (x3)': balance(3, 1),
};

// --- a unit with every man pinned, then left alone: minutes until half its men can act again.
//     While more than three quarters are pinned the floor applies: a quarter of the strength
//     comes off at 0.011486 of it a minute. Past that the remaining effectiveness grows by
//     0.011486 of itself a minute, from a quarter to half of the strength.
const LN2 = Math.log(2);
{
  const w = buildWorld(tinyScenario({ rows: ['..'], forces: [force('a', 0, COMPANY)], durationS: 6 * 3600, tickS: 60 }));
  const e = w.elements[0];
  e.suppressionX1E6 = present(e) * FX;
  e.ineffective = true;
  e.posture = 'ineffective';
  while (!w.over && e.ineffective) step(w);
  const rallied = w.events.find((x) => x.kind === 'ElementRallied');
  const d = SUPPRESSION_DECAY_PER_MIN_X1E6 / 1e6;
  out.pinnedUnitRally = {
    measuredMinutes: rallied ? rallied.clock / 60 : null,
    minutesOnTheFloor: r(1 / d, 1),
    minutesDoublingFromAQuarterToHalf: r(LN2 / Math.log(1 + d), 1),
  };
}

// --- the other Dupuy figure as the calibration: the division average spread over the same contact hours ---
const divisionAveragePctPerDay = norm('WWII_DIV_ENGAGEMENT_CASUALTIES_PCT_DAY');
const contactHours = norm('CONTACT_HOURS_PER_INTENSE_DAY');
out.divisionAverage = {
  pctPerDay: divisionAveragePctPerDay,
  pctPerContactHour: divisionAveragePctPerDay / contactHours,
  howManyTimesLethalTheCeilingIs: r(REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 10_000 / (divisionAveragePctPerDay / contactHours), 1),
};

// --- one company against one in a village, ten hours: losses of both sides as a share of strength ---
const villageLossPct: number[] = [];
for (let seed = 1; seed <= 4; seed++) {
  const s = tinyScenario({ rows: ['.v.'], seed, durationS: 10 * 3600, tickS: 60, forces: [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)] });
  const w = buildWorld(s);
  while (!w.over) step(w);
  for (const e of w.elements) villageLossPct.push((100 * e.casualtyCount) / e.roster);
}
out.oneCompanyAgainstOneInAVillage = {
  seeds: 4,
  hours: 10,
  minLossPct: r(Math.min(...villageLossPct), 1),
  maxLossPct: r(Math.max(...villageLossPct), 1),
};

// --- calibration smoke test: 100 seeds, one hour, both holding in the open ---
const H = 3600;
const TICK = 60;
let realised = 0;
let companies = 0;
let expectation = 0; // the engine's own analytic expectation, summed over every sub-step
let expectationFullAim = 0; // the same with labour quality forced to 1
for (let seed = 1; seed <= 100; seed++) {
  const s = tinyScenario({ rows: ['...'], seed, durationS: H, tickS: TICK, forces: [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)] });
  const w = buildWorld(s);
  while (!w.over) {
    const before = w.elements.map((e) => present(e));
    step(w);
    companies += (2 * TICK) / H;
    for (const f of w.elements) {
      const t = w.elements[1 - f.id];
      if (before[t.id] <= 0 || f.lastVolumeX1E6 <= 0) continue;
      // inflict is X1E6 per labour-hour and aim is X1E6: their product is scaled by 10^12
      const rate = (before[t.id] * f.lastInflictPerLaborHourX1E6 * (TICK / H) * 1000) / t.lastResistPermille;
      expectation += (rate * f.lastAimX1E6) / 1e12;
      expectationFullAim += rate / 1e6;
    }
  }
  realised += w.elements.reduce((a, e) => a + e.casualtyCount, 0);
}
const perCompanyHour = realised / companies;
const targetFull = (REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 1e6) * 110;
out.smokeTest = {
  realisedLosses: realised,
  companyHours: r(companies, 0),
  realisedPerCompanyHour: r(perCompanyHour, 3),
  realisedPctPerHour: r((100 * perCompanyHour) / 110, 3),
  targetPerCompanyHourUnsuppressedHolding: r(targetFull / 1.2, 3),
  targetPctPerHourUnsuppressedHolding: r((100 * targetFull / 1.2) / 110, 3),
  ratioToUnsuppressedTarget: r(perCompanyHour / (targetFull / 1.2), 3),
  analyticExpectationWithSuppression: r(expectation, 1),
  analyticExpectationUnsuppressed: r(expectationFullAim, 1),
  ratioToAnalyticExpectation: r(realised / expectation, 3),
  within25Pct: Math.abs(perCompanyHour / (targetFull / 1.2) - 1) <= 0.25,
};

// --- the demo world ---
out.demoWorld = {
  soldiers: demo.soldiers.n,
  elements: demo.elements.length,
  rkka: demo.elements.filter((e) => e.side === 0).reduce((a, e) => a + e.roster, 0),
  wehrmacht: demo.elements.filter((e) => e.side === 1).reduce((a, e) => a + e.roster, 0),
  ticks: demo.scenario.time.durationS / demo.scenario.time.baseTickS,
};

// --- headless throughput (wall clock is read here, outside the simulation) ---
runWithPolicy(villageScenario(), commanderIntent); // warm-up
const N = 20;
const t0 = performance.now();
let ticks = 0;
for (let i = 0; i < N; i++) ticks += runWithPolicy(villageScenario(), commanderIntent).w.tick;
const ms = performance.now() - t0;
out.throughput = { runs: N, ticks, ticksPerSecond: Math.round(ticks / (ms / 1000)), msPerRun: r(ms / N, 1) };

out.design = DESIGN;
const text = JSON.stringify(out, null, 2);
console.log(text);
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/facts.json', import.meta.url), text + '\n');

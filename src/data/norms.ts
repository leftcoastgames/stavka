/**
 * Engine-layer norms (M0): `normsTable.ts` is the researched table (A13 — provenance and all
 * divergent candidates kept), resolved here into the integer fixed-point values the simulation reads.
 * Constants are stored per hour or per day (A3); each process converts with the dt it is given.
 */
import { CONSTANTS, SOURCES } from './normsTable.ts';
import { FX, idiv } from '../core/int.ts';

import type { NormConstant } from './normsTable.ts';
import type { MaterialId, TerrainKind } from '../core/types.ts';

export { CONSTANTS, SOURCES } from './normsTable.ts';
export type { Candidate, NormConstant, SourceRef } from './normsTable.ts';
export { FX } from '../core/int.ts';

/** Integer division (re-exported so callers keep one name for it). */
export const div = idiv;

/** The selected value of one constant, by id; unknown ids throw. */
export function norm(id: string): number {
  const c = CONSTANTS.find((k) => k.id === id);
  if (!c) throw new Error(`unknown norm: ${id}`);
  return c.selected;
}

/** The full table entry of one constant, by id; unknown ids throw. */
export function normEntry(id: string): NormConstant {
  const c = CONSTANTS.find((k) => k.id === id);
  if (!c) throw new Error(`unknown norm: ${id}`);
  return c;
}

/** Structural checks on the table itself. Returns a list of problems (empty = healthy). */
export function validateNorms(): string[] {
  const problems: string[] = [];
  const ids = SOURCES.map((s) => s.id);
  for (const c of CONSTANTS) {
    if (!['primary', 'secondary', 'snippet', 'derived', 'design'].includes(c.status)) {
      problems.push(`${c.id}: bad status ${c.status}`);
    }
    if (c.candidates.length === 0) problems.push(`${c.id}: no candidates`);
    for (const k of c.candidates) {
      if (!ids.includes(k.sourceId)) problems.push(`${c.id}: candidate cites unregistered source ${k.sourceId}`);
      if (!Number.isFinite(k.value)) problems.push(`${c.id}: non-finite candidate value`);
    }
    if (!Number.isFinite(c.selected)) problems.push(`${c.id}: non-finite selected value`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Reference against which the lethality and suppression knobs are calibrated.
// One RKKA rifle company as fielded in the demo scenario (see scenarios/village.ts).
// ---------------------------------------------------------------------------
export const REFERENCE_COMPANY = { men: 110, rifles: 82, smg: 16, lmg: 12 } as const;

/** Weapon classes. `caliber` pools ammunition: 1 = rifle-calibre pool, 2 = pistol-calibre pool. */
export type WeaponClass = 'rifle' | 'smg' | 'lmg' | 'hmg';

export const WEAPON_CLASSES: WeaponClass[] = ['rifle', 'smg', 'lmg', 'hmg'];

export interface WeaponNorms {
  /** rounds per HOUR of intense contact, X1E6 (per-intense-day norm / CONTACT_HOURS_PER_INTENSE_DAY) */
  roundsPerHourX1E6: number;
  /** rounds per hour in tenths — exact integer form used for calibration arithmetic */
  roundsPerHourTenths: number;
  /** carried rounds per weapon at the start of a scenario */
  carriedRounds: number;
  /** men needed to serve one weapon */
  crew: number;
  caliber: 1 | 2;
  /** norm ids this weapon's numbers come from */
  normIds: string[];
}

const CONTACT_H = norm('CONTACT_HOURS_PER_INTENSE_DAY'); // 10

/** Rounds per German heavy machine gun at the start (DESIGN: no carried-load source captured). */
const HMG_CARRIED_ROUNDS = 1500;

export const WEAPONS: Record<WeaponClass, WeaponNorms> = {
  rifle: {
    roundsPerHourTenths: div(norm('RIFLE_ROUNDS_PER_INTENSE_DAY') * 10, CONTACT_H),
    roundsPerHourX1E6: 0,
    carriedRounds: norm('RIFLE_CARRIED_ROUNDS'),
    crew: 1,
    caliber: 1,
    normIds: ['RIFLE_ROUNDS_PER_INTENSE_DAY', 'RIFLE_CARRIED_ROUNDS'],
  },
  smg: {
    roundsPerHourTenths: div(norm('SMG_PPSH_ROUNDS_PER_INTENSE_DAY') * 10, CONTACT_H),
    roundsPerHourX1E6: 0,
    carriedRounds: norm('PPSH_CARRIED_DRUMS') * 71,
    crew: 1,
    caliber: 2,
    normIds: ['SMG_PPSH_ROUNDS_PER_INTENSE_DAY', 'PPSH_CARRIED_DRUMS'],
  },
  lmg: {
    roundsPerHourTenths: div(norm('LMG_DP_ROUNDS_PER_INTENSE_DAY') * 10, CONTACT_H),
    roundsPerHourX1E6: 0,
    carriedRounds: norm('DP_GUNNER_CARRIED_DISCS') * norm('DP_PAN_ROUNDS'),
    crew: norm('DP_CREW_MEN'),
    caliber: 1,
    normIds: ['LMG_DP_ROUNDS_PER_INTENSE_DAY', 'DP_GUNNER_CARRIED_DISCS', 'DP_PAN_ROUNDS', 'DP_CREW_MEN'],
  },
  hmg: {
    roundsPerHourTenths: div(norm('HMG_MAXIM_ROUNDS_PER_INTENSE_DAY') * 10, CONTACT_H),
    roundsPerHourX1E6: 0,
    carriedRounds: HMG_CARRIED_ROUNDS,
    crew: 2,
    caliber: 1,
    normIds: ['HMG_MAXIM_ROUNDS_PER_INTENSE_DAY'],
  },
};
for (const w of WEAPON_CLASSES) {
  const n = WEAPONS[w];
  if (!Number.isInteger(n.roundsPerHourTenths)) throw new Error(`rounds/hour of ${w} is not a multiple of 0.1`);
  n.roundsPerHourX1E6 = n.roundsPerHourTenths * 100_000;
}

// ---------------------------------------------------------------------------
// Derived space / time constants
// ---------------------------------------------------------------------------

/** Hex edge in mm (scenario may override; this is the demo value from the table). */
export const HEX_EDGE_MM = norm('HEX_EDGE_DEMO_M') * 1000;

/**
 * Distance between the centres of two adjacent hexes = sqrt(3) * edge, rounded to mm.
 * For a 250 m edge: sqrt(3) * 250 000 = 433 012.70 -> 433 013. Stored as an integer so
 * the sim never evaluates a square root (tests/checks re-derive it with Math.sqrt).
 */
export const HEX_STEP_MM = 433_013;

/** ln(2) in fixed point (0.69314718056...). Used for half-life decay; integer literal, never computed. */
export const LN2_X1E6 = 693_147;

/**
 * Fraction of its suppression basis an element recovers per whole minute:
 *   1 − 2^(−1 min / SUPPRESSION_DECAY_HALFLIFE_H) = 0.011485980... (half-life 1 h).
 * Computed offline to six decimals and stored as an integer literal, like LN2_X1E6:
 * applying it once per simulated minute (not once per tick) keeps recovery
 * independent of the tick size (A3). Tests re-derive it with Math.pow.
 */
export const SUPPRESSION_DECAY_PER_MIN_X1E6 = 11_486;

/** BU-42 п.816: 4 km/h, expressed in mm per hour (integer). This is the norm of the
 *  march factory: what one labour-hour of an infantryman delivers on open ground at
 *  the normative load, before terrain and labour quality are applied. */
export const INF_MARCH_MM_PER_H = norm('INF_MARCH_DAY_KMH') * 1_000_000;

/** Order runners travel at foot-march speed (derived from BU-42 п.816). */
export const ORDER_RUNNER_MM_PER_H = norm('ORDER_SPEED_FOOT_KMH') * 1_000_000;

// ---------------------------------------------------------------------------
// Calibration of the combat factory (DESIGN choices anchored to sourced brackets)
// ---------------------------------------------------------------------------

/**
 * Target casualty rate for the REFERENCE DUEL: two identical reference companies
 * in one hex, both at marksmanship 50, no cover. Chosen at the captured
 * small-unit ceiling expressed per contact hour:
 *   SMALL_UNIT_DEFENDER_MAX_PCT_DAY (21.6 %/day, Dupuy QJM tag) / CONTACT_HOURS (10)
 *   = 2.16 % of strength per contact hour.
 * Rationale: the bracket's low end (1-3 %/day) averages division engagements over
 * whole days including hours without close contact. In this model units only
 * fight when they share a hex (A2), so the same-hex duel IS the intense part.
 */
export const REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 =
  div(norm('SMALL_UNIT_DEFENDER_MAX_PCT_DAY') * 10_000, CONTACT_H);

/**
 * Suppression at which the reference duel settles, as a fraction of strength
 * (X1E6). With recovery proportional to min(suppressed, effective) this is also
 * the tipping point: a unit more than half suppressed collapses (see SUPPRESSION
 * notes in README). 0.4 keeps an equal duel stable at 40 % and lets a 2:1
 * volume ratio in cover (resist 1.38) drive the defender to combat-ineffective.
 */
export const REFERENCE_DUEL_SUPPRESSION_X1E6 = 400_000;

/** Rifles the reference company actually serves: its 12 LMG assistants are busy
 *  crewing (the Leontief rule of combat.ts servedWeapons), so 70 rifles fire. */
export const REFERENCE_RIFLES_SERVED: number =
  REFERENCE_COMPANY.men - REFERENCE_COMPANY.smg - REFERENCE_COMPANY.lmg * WEAPONS.lmg.crew;

/** Reference company's hourly fire volume, in rounds-per-hour tenths (exact integer). */
export const REFERENCE_VOLUME_TENTHS_PER_HOUR: number =
  REFERENCE_RIFLES_SERVED * WEAPONS.rifle.roundsPerHourTenths +
  REFERENCE_COMPANY.smg * WEAPONS.smg.roundsPerHourTenths +
  REFERENCE_COMPANY.lmg * WEAPONS.lmg.roundsPerHourTenths;

/**
 * Expected casualties per rifle-calibre/pistol round landing in the target hex
 * (X1E6), for a firer at marksmanship 50 and full effectiveness:
 *   CPR = targetRate * N_ref / volumePerHour
 * The table's ROUNDS_PER_HIT_WW2_CONTEXT (10 000-50 000 per hit, all arms) is the
 * cross-check, not the source: this figure is a design calibration.
 */
export const CASUALTIES_PER_ROUND_X1E6: number = div(
  REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 * REFERENCE_COMPANY.men * 10,
  REFERENCE_VOLUME_TENTHS_PER_HOUR,
);

/**
 * Man-equivalents suppressed per round received (X1E6), before the target's resistance:
 *   SPR = S_ref * ln2 * N_ref / volumePerHour   (S_ref = settled suppression fraction)
 */
export const SUPPRESSION_PER_ROUND_X1E6: number = div(
  div(REFERENCE_DUEL_SUPPRESSION_X1E6 * LN2_X1E6, FX) * REFERENCE_COMPANY.men * 10,
  REFERENCE_VOLUME_TENTHS_PER_HOUR,
);

/** Marksmanship score that counts as factor 1.0 (a "trained average" shot). */
export const SKILL_BASELINE = 50;

// ---------------------------------------------------------------------------
// M0 design rules (no source; every one is TUNE and listed in the README)
// ---------------------------------------------------------------------------

export const DESIGN = {
  /** Leontief fallback (A14): below this share of ammunition need the process is meleeAssault. */
  meleeFracX1E6: 250_000,
  /** meleeAssault output as a share of the ammunition-fired process */
  meleeOutputX1E6: 100_000,
  /** meleeAssault divides the unit's own resistance by this (X1E6) */
  meleeSelfRiskX1E6: 1_500_000,
  /** per-soldier hit probability cap per combat sub-step (X1E6) */
  hitCapX1E6: 500_000,
  /** combat factory sub-step ceiling in seconds; keeps integer ranges and draw granularity bounded for any tick */
  combatSubstepMaxS: 60,
  /** forced withdrawal (yield) speed as a share of march speed */
  yieldSpeedPct: 75,
  /** The labour split in contact: the share of an element's heads that manoeuvre while
   *  it is in contact, is not holding, and still has room to close. The other heads are
   *  its fire base. Once the closing is blocked every head fights. */
  contactMarchPct: 50,
  /** The labour split of the ordered fighting retreat (the fightingRetreat doctrine):
   *  the share of an element's heads that march it out of a hex the enemy is in while
   *  the rest stay its fire base. The closing split run in reverse; it is its own knob
   *  because a withdrawal has no reason to be rated like an advance. */
  retreatMarchPct: 50,
  /** How much of a hex an element may close while the enemy still holds it, as a share
   *  of the centre-to-centre distance (X1E6): the two sides in a hex meet in the middle. */
  contactLineX1E6: 500_000,
  /** a combat-ineffective element rallies once its effectiveness is back at this share of strength (hysteresis against re-collapsing at once) */
  rallyEffectivenessPct: 50,
  /** ---- The analytic footprint (M1.1b): a hex-aligned rectangle, area ∝ bodies ----
   *  All TUNE: the BU-42 deployed-interval research has not been run
   *  (decisions.md 2026-12-31). 2 m of front per rifleman in line, capped at
   *  300 m for a company; 40 m² per body fills the depth, floored at 10 m; the
   *  march column walks two files abreast (4 m). The compression walk (M1.1d)
   *  deploys the column into the line on contact. */
  footprint: {
    frontagePerBodyMm: 2000,
    maxFrontageMm: 300000,
    minDepthMm: 10000,
    areaPerBodyMm2: 40000000,
    columnFrontageMm: 40000,
  } as const,
  /** ---- Morale, the social contagion (morale-research-dossier.md) ----
   *  Every value here is TUNE; the ORDERINGS are grounded, the magnitudes are calibration. */
  morale: {
    /** labour-quality multiplier by morale state, permille of the suppression quality:
     *  high +15 % (cohesion effects real but modest, MacCoun-Hix), low −25 % (the
     *  Stouffer "few times" incapacity band), routing fires with nobody. */
    qualityPermille: { nominal: 1000, high: 1150, low: 750, routing: 0 } as Record<string, number>,
    /** routing hazard per minute of enemy contact for an untouched company, X1E6.
     *  Calibrated against RAND MG191: at the worst intensity ratio (86 psychiatric
     *  per 100 physical) a company taking ~1 casualty/hour of contact must rout at
     *  most once per several hours; the number stays small for a fresh unit. */
    routSpawnPerContactMinX1E6: 278,
    /** cumulative-loss share past which the routing hazard climbs steeply, % (Dupuy 40 %
     *  rule: the AVERAGE battalion breakpoint, wide spread — a hazard, not a law). */
    routLossSharePct: 40,
    /** how steeply losses past the breakpoint raise the hazard: the multiplier is
     *  1 + overShare × this (X1E6 of multiplier per unit share of extra losses).
     *  500_000 X1E6 = ×0.5 per percentage point over: 10 points over is ×6,
     *  20 points over ×11 — a bloodied unit routs at tens of times the fresh rate. */
    routLossSteepnessX1E6: 500_000,
    /** hazard of low morale per minute of contact after a lost engagement, X1E6 */
    lowSpawnPerContactMinX1E6: 5_556,
    /** chance a unit in contact catches high morale when the enemy in its hex
     *  breaks and the engagement ends (a won fight), X1E6: about one win in six */
    highSpawnOnWinX1E6: 167_000,
    /** half-lives of the states, minutes. Routing shortest (Quarantelli: episodes of
     *  short duration; Order 227: 93 % of detained men returned to their units at once),
     *  high medium, low longest (the chronic residue; RTD-in-days literature). */
    halfLifeMin: { routing: 10, high: 60, low: 180 } as Record<string, number>,
    /** contagion: per-minute chance per affected adjacent friendly unit, X1E6. Complex
     *  contagion (Granovetter, Centola-Macy): one exposed neighbour is rarely enough,
     *  and the receiver's own conditions gate it (Quarantelli: spectators don't catch it). */
    contagionPerMinPerSourceX1E6: 111,
    /** how much the receiver's own material conditions scale contagion: isolated (no
     *  friendly adjacent unit) multiplies it by this (Shils-Janowitz isolation), and each
     *  adjacent friendly unit divides it, down to this floor. Permille. */
    contagionIsolationMultX1E6: 3_000_000,
    contagionSupportDivPermille: 500,
    /** a morale state below this charge (X1E6) is gone: control returns */
    decayFloorX1E6: 50_000,
  } as const,
  /** terrain: movement speed as % of BU-42 march speed. Sourced for open ground and road
   *  only (BU-42 п.816); the rest is design. Marsh and ford cost the most time, and the
   *  ford is a stream hex a column can wade, so there is no cover in it either.
   *  A ravine cannot be entered at all.
   *  M1: kept for the hex-aid layer and the not-yet-ported phases; the field
   *  lattice resolves terrain through terrainMaterials below. */
  terrainSpeedPct: { open: 100, road: 100, forest: 60, village: 70, bridge: 100, hill: 80, trench: 70, marsh: 40, ford: 50, ravine: 0 } as Record<TerrainKind, number>,
  /** terrain: resistance to casualties and suppression, permille (1000 = none). It protects
   *  whoever stands in the hex, attacker included: M0's cover is symmetric (SCENARIOS.md,
   *  "The Hill" and "The Dug-in Line"). Forest and village are design; so are the hill and
   *  the trench. Marsh and ford are open ground as far as fire is concerned.
   *  M1: kept for the hex-aid layer; the field resolves cover through terrainMaterials. */
  terrainResistPermille: { open: 1000, road: 1000, forest: 1150, village: 1150, bridge: 1000, hill: 1250, trench: 1700, marsh: 1000, ford: 1000, ravine: 1000 } as Record<TerrainKind, number>,
  /** ---- The field lattice (M1): per-material scalars, permille of the base rate ----
   *  speedPm  movement speed over the material (BU-42 п.816 for open; the rest TUNE,
   *           anchored on the m0 hex percentages: forest 600, urban 700, wet 400-500)
   *  coverPm  resistance to casualties and suppression (1000 = none; m0 anchors:
   *           forest 1150, urban 1150). RUBBLE COVERS BETTER THAN STANDING URBAN
   *           (1300 > 1150): the Stalingrad lesson, and M1's transformation rule.
   *  sightPm  how far the eye reaches over the material (1000 = clear)
   *  rangePm  how far direct fire reaches over the material (1000 = stated range:
   *           the Mosin's 800 m matters in a field and not in a forest)
   *  water is uncrossable at high share (waterImpassablePermille) and slows wading
   *  at lower shares. All values TUNE except open's speed (sourced). */
  terrainMaterials: {
    open: { speedPm: 1000, coverPm: 1000, sightPm: 1000, rangePm: 1000 },
    forest: { speedPm: 600, coverPm: 1150, sightPm: 500, rangePm: 600 },
    urban: { speedPm: 700, coverPm: 1150, sightPm: 600, rangePm: 700 },
    water: { speedPm: 400, coverPm: 1000, sightPm: 1000, rangePm: 1000 },
    crater: { speedPm: 800, coverPm: 1100, sightPm: 900, rangePm: 900 },
    blowdown: { speedPm: 400, coverPm: 1200, sightPm: 400, rangePm: 400 },
    rubble: { speedPm: 500, coverPm: 1300, sightPm: 400, rangePm: 400 },
  } as Record<MaterialId, { speedPm: number; coverPm: number; sightPm: number; rangePm: number }>,
  /** a cell whose water share is at least this, permille, cannot be crossed on
   *  foot (a stream or a gorge: the legend paints stream at 1000). Below it the
   *  water merely slows: marsh paints 800 and ford 700, both wadeable. TUNE; it
   *  must sit strictly between the marsh and the stream recipes (#19). */
  waterImpassablePermille: 900,
  /** posture: resistance multiplier, permille */
  postureResistPermille: { move: 1000, hold: 1200 } as Record<string, number>,
  /** rations carried at start, days (A7: carried load only) */
  rationsDays: 2,
  waterDays: 1,
  /** hmg rounds per gun (DESIGN) */
  hmgCarriedRounds: HMG_CARRIED_ROUNDS,
} as const;

/** Rations and water: integer consumption helpers (per man-day norms from the table). */
export const RATION_KCAL_PER_DAY = norm('FRONT_RATION_KCAL_MIN');
export const WATER_ML_PER_DAY = norm('WATER_DRINKING_L_DAY') * 1000;

/** Marksman skill factor X1E6 for a given mean marksmanship score. */
export function skillFactorX1E6(meanMarksmanshipX100: number): number {
  // meanMarksmanshipX100 is the mean score times 100, so the division stays integral.
  return div(meanMarksmanshipX100 * FX, SKILL_BASELINE * 100);
}

/** Rounds needed per hour by a weapon count, X1E6 rounds/hour. */
export function hourlyNeedX1E6(counts: Record<WeaponClass, number>): number {
  let total = 0;
  for (const w of WEAPON_CLASSES) total += counts[w] * WEAPONS[w].roundsPerHourX1E6;
  return total;
}

/** Human-readable provenance line for a constant id (used by reports). */
export function provenanceLine(id: string): string {
  const c = normEntry(id);
  return `${c.id} = ${c.selected} ${c.dimension} [${c.status}; ${c.candidates.map((k) => `${k.value}@${k.sourceId}`).join(', ')}]`;
}

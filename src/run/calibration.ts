/**
 * Prints the constants the simulation actually resolved, with provenance, so a report reader
 * can trace every number (A13). The dump is read-only and covers only the norms the engine
 * actually loads.
 */
import { CONSTANTS } from '../data/normsTable.ts';
import {
  CASUALTIES_PER_ROUND_X1E6,
  DESIGN,
  HEX_STEP_MM,
  INF_MARCH_MM_PER_H,
  LN2_X1E6,
  REFERENCE_COMPANY,
  REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6,
  REFERENCE_DUEL_SUPPRESSION_X1E6,
  REFERENCE_VOLUME_TENTHS_PER_HOUR,
  SUPPRESSION_PER_ROUND_X1E6,
  WEAPONS,
} from '../data/norms.ts';

const USED_NORMS = [
  'INF_MARCH_DAY_KMH',
  'ORDER_SPEED_FOOT_KMH',
  'RIFLE_ROUNDS_PER_INTENSE_DAY',
  'SMG_PPSH_ROUNDS_PER_INTENSE_DAY',
  'LMG_DP_ROUNDS_PER_INTENSE_DAY',
  'HMG_MAXIM_ROUNDS_PER_INTENSE_DAY',
  'RIFLE_CARRIED_ROUNDS',
  'DP_GUNNER_CARRIED_DISCS',
  'DP_PAN_ROUNDS',
  'PPSH_CARRIED_DRUMS',
  'DP_CREW_MEN',
  'SMALL_UNIT_DEFENDER_MAX_PCT_DAY',
  'CONTACT_HOURS_PER_INTENSE_DAY',
  'SUPPRESSION_DECAY_HALFLIFE_H',
  'FRONT_RATION_KCAL_MIN',
  'WATER_DRINKING_L_DAY',
  'HEX_EDGE_DEMO_M',
];

/** The used norms as a keyed record for the report. */
export function calibrationDump(): Record<string, unknown> {
  const norms = CONSTANTS.filter((c) => USED_NORMS.includes(c.id)).map((c) => ({
    id: c.id,
    dimension: c.dimension,
    status: c.status,
    selected: c.selected,
    candidates: c.candidates.map((k) => ({ value: k.value, source: k.sourceId })),
  }));
  return {
    referenceCompany: REFERENCE_COMPANY,
    referenceVolumeRoundsPerContactHour: REFERENCE_VOLUME_TENTHS_PER_HOUR / 10,
    referenceDuelTargetPctPerContactHour: REFERENCE_DUEL_PCT_PER_CONTACT_HOUR_X1E6 / 10_000,
    referenceDuelSettledSuppressionFraction: REFERENCE_DUEL_SUPPRESSION_X1E6 / 1e6,
    casualtiesPerRound: CASUALTIES_PER_ROUND_X1E6 / 1e6,
    suppressionManEquivalentsPerRound: SUPPRESSION_PER_ROUND_X1E6 / 1e6,
    ln2: LN2_X1E6 / 1e6,
    marchMmPerHour: INF_MARCH_MM_PER_H,
    hexStepMm: HEX_STEP_MM,
    weapons: Object.fromEntries(
      Object.entries(WEAPONS).map(([k, v]) => [
        k,
        {
          roundsPerContactHour: v.roundsPerHourX1E6 / 1e6,
          carriedRoundsPerWeapon: v.carriedRounds,
          crew: v.crew,
          caliberPool: v.caliber,
        },
      ]),
    ),
    designRules: DESIGN,
    norms,
  };
}

/**
 * The scenario pack (SCENARIOS.md): twelve infantry-only battles built to tease the engine out of its clean 1-v-1 comfort —
 * narrow fronts with unreachable reserves, mid-battle reinforcements, pockets, pursuits off the map, shaping terrain, a
 * scripted enemy that counterattacks and delays — plus the doctrine experiment. Every scenario is data only (spec §4) and replays from the order log alone.
 */

// Legend shared by all maps here:
//   . open   r road   f forest   v village   s stream   b bridge
//   h hill   t trench   m marsh   w ford (a wadeable stream)   g ravine
import type { Scenario } from '../core/types.ts';
import { idiv } from '../core/int.ts';

const LEGEND: Scenario['map']['legend'] = {
  '.': 'open',
  r: 'road',
  f: 'forest',
  v: 'village',
  s: 'stream',
  b: 'bridge',
  h: 'hill',
  t: 'trench',
  m: 'marsh',
  w: 'ford',
  g: 'ravine',
};

/** The reference rifle company (110 men) and the German equivalents. */
const RIFLE_CO = { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 50 };
const RIFLE_CO_SHARP = { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 60 };
const GER_ZUG = { rifles: 26, smg: 4, lmg: 2, hmg: 0, marksmanship: 55 };
const GER_ZUG_STRONG = { rifles: 32, smg: 6, lmg: 3, hmg: 0, marksmanship: 55 };
const HQ_TOE = { rifles: 18, smg: 10, lmg: 0, hmg: 0, marksmanship: 50 };

/** Fill a scenario's defaults: the map from its legend rows, cadence from the tick, order edges west and east. */
function scenario(s: Omit<Scenario, 'aggregation' | 'cadence' | 'orderEdge' | 'hexEdgeMm' | 'map' | 'legend'> & {
  rows: string[];
  cadence?: Scenario['cadence'];
  hexEdgeMm?: number;
  orderEdge?: Scenario['orderEdge'];
}): Scenario {
  const { rows, cadence, hexEdgeMm, orderEdge, ...rest } = s;
  const tick = rest.time.baseTickS;
  // cadence in whole ticks, integer division only (the discipline scan holds here too)
  const supplyPerHour = idiv(3600, tick);
  const reportPerHalfHour = idiv(1800, tick);
  return {
    ...rest,
    map: { cols: rows[0].length, rows: rows.length, rowsTerrain: rows, legend: { ...LEGEND } },
    hexEdgeMm: hexEdgeMm ?? 250000,
    aggregation: 1,
    cadence: cadence ?? { supply: Math.max(1, supplyPerHour), report: Math.max(1, reportPerHalfHour) },
    orderEdge: orderEdge ?? [[0, 'west'], [1, 'east']],
  };
}

export const PACK: Scenario[] = [
  // 1 — The Causeway: a narrow front. Two companies cannot swing wide (marsh both
  // sides), and with hex capacity on, the reserve cannot pile into the fight either.
  /** A narrow causeway between marsh: no swinging wide, and hex capacity keeps the reserve out of the fight. */
  scenario({
    id: 'causeway',
    title: 'The Causeway — a narrow front, reserves that cannot reach',
    seed: 11,
    time: { durationS: 4 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: [
      'mm....mm',
      'mmr..rmm',
      'mm..h.mm',
      'mm....mm',
    ],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 10, toe: RIFLE_CO, directive: 'player', rallyHex: 10 },
      { id: 'a2', name: '2nd Rifle Co (reserve)', side: 0, hex: 2, toe: RIFLE_CO, directive: 'player', rallyHex: 2 },
      { id: 'g1', name: '1. Zug', side: 1, hex: 18, toe: GER_ZUG, directive: 'static', rallyHex: 18 },
      { id: 'g2', name: '2. Zug', side: 1, hex: 19, toe: GER_ZUG, directive: 'static', rallyHex: 19 },
    ],
    victory: { side: 0, objectiveHexes: [18, 19], holdTurns: 1 },
    capacityMen: 110,
  }),
  // 2 — The Relief March: reinforcements arriving mid-battle. The first company
  // must hold between two villages until the second marches on at H+2.
  /** Hold between two villages until the reinforcements march on at H+2. */
  scenario({
    id: 'relief',
    title: 'The Relief March — reinforcements arrive mid-battle',
    seed: 12,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['..v..', '.....', '..v..'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 7, toe: RIFLE_CO, directive: 'player', rallyHex: 7 },
      { id: 'a2', name: '2nd Rifle Co (arriving)', side: 0, hex: 5, toe: RIFLE_CO, directive: 'player', rallyHex: 5, arriveAtS: 7200 },
      { id: 'g1', name: '1. Zug', side: 1, hex: 2, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 2 },
      { id: 'g2', name: '2. Zug', side: 1, hex: 12, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 12 },
    ],
    victory: { side: 0, objectiveHexes: [2, 12], holdTurns: 1 },
  }),
  // 3 — The Pocket: a surrounded company. One company starts cut off behind the German
  // line with its line of retreat off the east edge; it must fight its way out while
  // the rest of the battalion attacks the rim of the pocket from the west.
  /** A company cut off behind the line fights its way out east while the battalion attacks the rim from the west. */
  scenario({
    id: 'pocket',
    title: 'The Pocket — a surrounded company breaks out',
    seed: 13,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....', '.....', '.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co (in the pocket)', side: 0, hex: 7, toe: RIFLE_CO, directive: 'player', rallyHex: 9, retreatEdge: 'east' },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'a3', name: '3rd Rifle Co', side: 0, hex: 10, toe: RIFLE_CO, directive: 'player', rallyHex: 10 },
      { id: 'g1', name: '1. Zug (blocking east)', side: 1, hex: 8, toe: GER_ZUG, directive: 'static', rallyHex: 8 },
      { id: 'g2', name: '2. Zug (north)', side: 1, hex: 2, toe: GER_ZUG, directive: 'static', rallyHex: 2 },
      { id: 'g3', name: '3. Zug (west)', side: 1, hex: 6, toe: GER_ZUG, directive: 'static', rallyHex: 6 },
    ],
    victory: { side: 0, objectiveHexes: [], holdTurns: 1, exitUnits: [0] },
  }),
  // 4 — The Pursuit: two beaten Züge run for the east edge. The player has blocking
  // positions on it and a company driving from behind — and the engine will still
  // teach the lesson: a broken unit on its line of retreat gets off the map, and an
  // over-eager assault is what opens the door for it.
  /** Two broken Züge run for the east edge under a scripted run plan; block them or run them down. */
  scenario({
    id: 'pursuit',
    title: 'The Pursuit — run them down before the map edge',
    seed: 14,
    time: { durationS: 5 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....', '.....', '.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co (blocking north)', side: 0, hex: 4, toe: RIFLE_CO, directive: 'player', rallyHex: 4 },
      { id: 'a2', name: '2nd Rifle Co (blocking south)', side: 0, hex: 9, toe: RIFLE_CO, directive: 'player', rallyHex: 9 },
      { id: 'a3', name: '3rd Rifle Co (driving)', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'g1', name: '1. Zug (breaking)', side: 1, hex: 2, toe: GER_ZUG, directive: 'static', rallyHex: 4, retreatEdge: 'east' },
      { id: 'g2', name: '2. Zug (breaking)', side: 1, hex: 6, toe: GER_ZUG, directive: 'static', rallyHex: 9, retreatEdge: 'east' },
    ],
    victory: { side: 1, objectiveHexes: [], holdTurns: 1, exitUnits: [3, 4] },
    enemyPlan: [
      { id: 'run-1', eid: 3, atClockS: 0, kind: 'move', to: -2 },
      { id: 'run-2', eid: 4, atClockS: 0, kind: 'move', to: -2 },
    ],
  }),
  // 5 — The Hill: one hex of high ground rates the march at 80% but protects at
  // 1250. Two attacks: the direct one over the hill, the wide one around it.
  /** High ground that slows the attacker (80 % march) and protects the holder (1250): over the hill or around it. */
  scenario({
    id: 'hill',
    title: 'The Hill — high ground that slows the attacker and protects the holder',
    seed: 15,
    time: { durationS: 5 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....', '.h...', '.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co (over the hill)', side: 0, hex: 6, toe: RIFLE_CO, directive: 'player', rallyHex: 6 },
      { id: 'a2', name: '2nd Rifle Co (around)', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'g1', name: '1. Zug (on the hill)', side: 1, hex: 7, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 7 },
    ],
    victory: { side: 0, objectiveHexes: [7], holdTurns: 1 },
  }),
  // 6 — The Dug-in Line: a trench hex (1700 resistance, 70% march) held by one
  // strong platoon; three companies must crack it frontally — no way around (streams
  // flank the approach, but the west edge is open ground so order runners get in).
  /** A frontal attack on a trench hex (1700 resistance) held by a strong platoon — no way around. */
  scenario({
    id: 'dug-in',
    title: 'The Dug-in Line — a frontal attack on a trench',
    seed: 16,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['......', 'ssttts', '......'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 1, toe: RIFLE_CO, directive: 'player', rallyHex: 1 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 5, toe: RIFLE_CO, directive: 'player', rallyHex: 5 },
      { id: 'a3', name: '3rd Rifle Co', side: 0, hex: 13, toe: RIFLE_CO, directive: 'player', rallyHex: 13 },
      { id: 'g1', name: '1. Zug (dug in)', side: 1, hex: 9, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 9 },
    ],
    victory: { side: 0, objectiveHexes: [9], holdTurns: 1 },
  }),
  // 7 — The Delaying Action: the German force IS doctrined (fightingRetreat). It
  // gives ground hex by hex, fighting as it goes; the player must take three hexes
  // against a withdrawing enemy — each one costs a fight at the line of contact.
  // The map is two rows so order runners can reach the units around the contact.
  /** A doctrined enemy gives ground hex by hex, fighting; taking each hex costs a fight at the line of contact. */
  scenario({
    id: 'delay',
    title: 'The Delaying Action — an enemy that retreats fighting (doctrine)',
    seed: 17,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.......', '.......'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 7, toe: RIFLE_CO, directive: 'player', rallyHex: 7 },
      { id: 'g1', name: '1. Zug (delaying)', side: 1, hex: 3, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 3, doctrine: ['fightingRetreat'] },
    ],
    victory: { side: 0, objectiveHexes: [3, 4, 5], holdTurns: 1 },
    enemyPlan: [
      // each step fires only once the player actually stands in the Zug's hex: the
      // rear guard holds its ground until contact, then leaves it fighting
      { id: 'back-1', eid: 2, whenPlayerIn: [3], kind: 'retreat', to: 4 },
      { id: 'back-2', eid: 2, whenPlayerIn: [4], kind: 'retreat', to: 5 },
      { id: 'back-3', eid: 2, whenPlayerIn: [5], kind: 'retreat', to: 6 },
    ],
  }),
  // 8 — The Counterattack: the enemy plan counterattacks the objective once the
  // player takes it. Holding against a riposte is a different skill from taking.
  /** The objective is not won when it is taken: a reserve ripostes once the player holds it. */
  scenario({
    id: 'counterattack',
    title: 'The Counterattack — the objective is not won when it is taken',
    seed: 18,
    time: { durationS: 5 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 4, toe: RIFLE_CO, directive: 'player', rallyHex: 4 },
      { id: 'g1', name: '1. Zug (holds the road)', side: 1, hex: 2, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 2 },
      { id: 'g2', name: '2. Zug (in reserve)', side: 1, hex: 3, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 3 },
    ],
    victory: { side: 0, objectiveHexes: [2], holdTurns: 2 },
    enemyPlan: [{ id: 'rip', eid: 3, whenPlayerIn: [2], kind: 'move', to: 2 }],
  }),
  // 9 — The Stream: a water line with one bridge and one ford. The crossing hexes
  // are chokepoints; the enemy holds the far bank. The map's flanks are open ground,
  // so the stream is a delay, not a wall — and the runners have a road in.
  /** A water line with one bridge and one ford — chokepoints against a defender on the far bank. */
  scenario({
    id: 'stream',
    title: 'The Stream — one bridge, one ford, a defender on the far bank',
    seed: 19,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.......', '...b...', '.......', '..www..', '.......'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 14, toe: RIFLE_CO, directive: 'player', rallyHex: 14 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 17, toe: RIFLE_CO, directive: 'player', rallyHex: 17 },
      { id: 'g1', name: '1. Zug (far bank)', side: 1, hex: 21, toe: GER_ZUG, directive: 'static', rallyHex: 21 },
      { id: 'g2', name: '2. Zug (far bank)', side: 1, hex: 3, toe: GER_ZUG, directive: 'static', rallyHex: 3 },
    ],
    victory: { side: 0, objectiveHexes: [3, 21], holdTurns: 1 },
  }),
  // 10 — The Ravine: a map split by an uncrossable gully except at one neck. The
  // direct route is a defile; the long way around the map edge is open.
  /** A gully splits the map: one neck, or the long way around. */
  scenario({
    id: 'ravine',
    title: 'The Ravine — one crossing of the gully',
    seed: 20,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['..g..', '..g..', '.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 1, toe: RIFLE_CO, directive: 'player', rallyHex: 1 },
      { id: 'g1', name: '1. Zug (neck)', side: 1, hex: 12, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 12 },
    ],
    victory: { side: 0, objectiveHexes: [12], holdTurns: 1 },
  }),
  // 11 — The Forest Approach: slow going (60% march, 1150 resistance) with the
  // enemy tucked deep. Both sides get cover; the fight is long.
  /** Slow going (60 % march) with cover for everyone and the enemy tucked deep — the fight is long. */
  scenario({
    id: 'forest',
    title: 'The Forest Approach — slow going, cover for everyone',
    seed: 21,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.fff..', '.fff..'],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 6, toe: RIFLE_CO, directive: 'player', rallyHex: 6 },
      { id: 'g1', name: '1. Zug (deep)', side: 1, hex: 4, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 4 },
    ],
    victory: { side: 0, objectiveHexes: [4], holdTurns: 1 },
  }),
  // 12 — The Breakout: the mirror of the pursuit. The player's one company starts
  // mid-map with its line of retreat off the east edge (exitUnits victory) while two
  // German platoons close in from the flanks. It must punch through or die.
  /** The pursuit mirrored: one company must punch through two closing platoons and leave the map alive. */
  scenario({
    id: 'breakout',
    title: 'The Breakout — get one company off the map, alive',
    seed: 22,
    time: { durationS: 5 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....', '.....'],
    forces: [
      { id: 'a1', name: '1st Rifle Co (breaking out)', side: 0, hex: 2, toe: RIFLE_CO, directive: 'player', rallyHex: 4, retreatEdge: 'east' },
      { id: 'g1', name: '1. Zug (closing)', side: 1, hex: 1, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 1 },
      { id: 'g2', name: '2. Zug (closing)', side: 1, hex: 6, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 6 },
    ],
    victory: { side: 0, objectiveHexes: [], holdTurns: 1, exitUnits: [0] },
    enemyPlan: [
      { id: 'close-1', eid: 1, atClockS: 0, kind: 'move', to: 2 },
      { id: 'close-2', eid: 2, atClockS: 600, kind: 'move', to: 2 },
    ],
  }),
];

/**
 * The doctrine experiment: the same fighting retreat told at five levels of combat
 * effectiveness (0, 20, 40, 60, 80 % of the company suppressed when the order lands).
 * The scenario is a probe, not a battle: the pack runner pins the company to the level
 * before submitting the retreat order (test/retreat.test.ts is the executable form).
 */
export const RETREAT_LEVELS = [0, 22, 44, 66, 88] as const;

/** The doctrine experiment's scenario: a probe company whose suppression the runner pins to the level before the retreat order lands. */
export function retreatExperimentScenario(suppressedMen: number): Scenario {
  return scenario({
    id: `fighting-retreat-${suppressedMen}`,
    title: `The Fighting Retreat — ${suppressedMen} of 110 men pinned when the order lands`,
    seed: 23,
    time: { durationS: 3 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    rows: ['.....'],
    forces: [
      { id: 'a', name: '1st Rifle Co (doctrined)', side: 0, hex: 0, toe: RIFLE_CO, directive: 'player', rallyHex: 0, doctrine: ['fightingRetreat'] },
      { id: 'g', name: '1. Zug', side: 1, hex: 1, toe: GER_ZUG, directive: 'static', rallyHex: 4 },
    ],
    victory: { side: 0, objectiveHexes: [], holdTurns: 1, exitUnits: [0] },
    // the runner never reaches the company in the contact hex once contact closes, so
    // the experiment applies the order directly at the moment of the probe
  });
}

export const VILLAGE_COMPANION: Scenario = scenario({
  id: 'village-companion',
  title: 'The Village (pack companion) — the demo battle on the pack runner',
  seed: 5,
  time: { durationS: 8 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
  rows: ['..v..', '.....', '..v..'],
  forces: [
    { id: 'hq', name: 'Battalion HQ', side: 0, hex: 6, toe: HQ_TOE, directive: 'player', rallyHex: 6 },
    { id: 'a1', name: '1st Rifle Co', side: 0, hex: 5, toe: RIFLE_CO, directive: 'player', rallyHex: 5 },
    { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 11, toe: RIFLE_CO, directive: 'player', rallyHex: 11 },
    { id: 'a3', name: '3rd Rifle Co', side: 0, hex: 12, toe: RIFLE_CO, directive: 'player', rallyHex: 12 },
    { id: 'g1', name: '1. Zug', side: 1, hex: 2, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 2 },
    { id: 'g2', name: '2. Zug', side: 1, hex: 10, toe: GER_ZUG_STRONG, directive: 'static', rallyHex: 10 },
  ],
  victory: { side: 0, objectiveHexes: [2, 10], holdTurns: 1 },
});

export const PACK_ALL: Scenario[] = [...PACK, VILLAGE_COMPANION, ...RETREAT_LEVELS.map(retreatExperimentScenario)];

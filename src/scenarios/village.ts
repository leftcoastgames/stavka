/**
 * Demo scenario "The Village" (spec §15).
 *
 * A Soviet rifle battalion (three companies and a headquarters, 358 men) enters
 * from the west edge and must take a village held by a reinforced German company
 * (130 men, two heavy machine guns) that holds the three objective hexes.
 * Map 5 x 5 hexes of 250 m (about 2.2 x 2.4 km): open fields, woods in the
 * north-west and south-west, a stream that can only be crossed at the bridge,
 * and the village on the east road.
 *
 * Provenance of the numbers:
 *  - RKKA company weapons (82 rifles incl. 12 DP assistants, 16 PPSh, 12 DP) and
 *    the 110-man strength follow the spec's battalion of 3 x ~110 + HQ; the
 *    16 SMG / 12 LMG figures are ISAEV_COMPANY (secondary).
 *  - German order of battle is a DESIGN PLACEHOLDER: no German TO&E source has
 *    been captured. 130 men = 114 riflemen + 12 LMG crew + 4 HMG crew, split into
 *    three groups. The Maxim ammunition norm stands in for the MG 34.
 *  - Marksmanship 50 for both sides: no sourced national skill difference, so none
 *    is assumed.
 */
import type { OrderInput, Scenario } from '../core/types.ts';
import { PLAYER } from '../core/types.ts';
import { idiv } from '../core/int.ts';
import { norm } from '../data/norms.ts';

const ROWS = ['ffsvv', 'f.svv', 'rrbvv', '..svv', 'ffs.v'];

/** Hex indices used by the scenario (row-major, index = row * 5 + col). */
export const VILLAGE = {
  bridge: 12,
  crossroads: 13, // (3,2) village street on the east road
  eastEnd: 14, // (4,2) east end of the village
  northVillage: 9, // (4,1) village north of the road
  objectives: [13, 14, 9],
  germanRally: 24, // (4,4) south-east corner of the village
  rkkaRally: 15, // (0,3) west edge
} as const;

export const ELEMENT_IDS = {
  hq: 0,
  c1: 1,
  c2: 2,
  c3: 3,
  g1: 4,
  g2: 5,
  g3: 6,
} as const;

/** rifles counts riflemen separate from machine-gun crews: men = rifles + smg + 2 × lmg + 2 × hmg */
const company = { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 50 }; // 110 men
const hq = { rifles: 12, smg: 8, lmg: 4, hmg: 0, marksmanship: 50 }; // 28 men
const germanRifleGroup = { rifles: 38, smg: 0, lmg: 2, hmg: 0, marksmanship: 50 }; // 42 men
const germanHmgGroup = { rifles: 38, smg: 0, lmg: 2, hmg: 2, marksmanship: 50 }; // 46 men

export function villageScenario(): Scenario {
  return {
    id: 'village',
    title: 'The Village',
    seed: 421942,
    time: { durationS: 8 * 3600, compression: 20, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    cadence: { supply: 60, report: 10 },
    map: {
      cols: 5,
      rows: 5,
      rowsTerrain: ROWS,
      legend: { '.': 'open', r: 'road', f: 'forest', v: 'village', s: 'stream', b: 'bridge' },
    },
    hexEdgeMm: norm('HEX_EDGE_DEMO_M') * 1000,
    aggregation: 1,
    orderEdge: [
      [0, 'west'],
      [1, 'east'],
    ],
    forces: [
      { id: 'hq', name: 'Battalion HQ', side: PLAYER, hex: 15, toe: hq, directive: 'player', rallyHex: VILLAGE.rkkaRally },
      { id: 'c1', name: '1st Rifle Company', side: PLAYER, hex: 15, toe: company, directive: 'player', rallyHex: VILLAGE.rkkaRally },
      { id: 'c2', name: '2nd Rifle Company', side: PLAYER, hex: 10, toe: company, directive: 'player', rallyHex: VILLAGE.rkkaRally },
      { id: 'c3', name: '3rd Rifle Company', side: PLAYER, hex: 6, toe: company, directive: 'player', rallyHex: VILLAGE.rkkaRally },
      { id: 'g1', name: '1. Zug', side: 1, hex: VILLAGE.crossroads, toe: germanRifleGroup, directive: 'static', rallyHex: VILLAGE.germanRally },
      { id: 'g2', name: '2. Zug (s.M.G.-Zug)', side: 1, hex: VILLAGE.eastEnd, toe: germanHmgGroup, directive: 'static', rallyHex: VILLAGE.germanRally },
      { id: 'g3', name: '3. Zug', side: 1, hex: VILLAGE.northVillage, toe: germanRifleGroup, directive: 'static', rallyHex: VILLAGE.germanRally },
    ],
    victory: { side: PLAYER, objectiveHexes: [...VILLAGE.objectives], holdTurns: 2 },
  };
}

/** A scenario variant with a different tick, for the tick-adaptability tests. */
export function villageScenarioWithTick(tickS: number): Scenario {
  const s = villageScenario();
  s.time.baseTickS = tickS;
  s.id = `village-t${tickS}`;
  // supply and reports stay on the same wall-clock periods
  const scale = Math.max(1, idiv(60, tickS));
  s.cadence = { supply: 60 * scale, report: 10 * scale };
  const rem = s.time.durationS % tickS;
  if (rem !== 0) s.time.durationS += tickS - rem;
  return s;
}

/**
 * The opening orders: the commander's intent. The stream forces all three
 * companies over the bridge. 1st takes the crossroads and holds it; 2nd and 3rd
 * go on to the east end and then turn north to the north village, massing two
 * companies on each strongpoint. HQ stops at the bridge. A company that enters a
 * hex the enemy still holds is stopped by the contact and resumes its route once
 * the enemy yields. Follow-up orders come from the commander policy in run/script.ts.
 */
export const OPENING_ORDERS: OrderInput[] = [
  { eid: ELEMENT_IDS.c1, kind: 'move', route: [15, 11, 12, 13] },
  { eid: ELEMENT_IDS.c2, kind: 'move', route: [10, 11, 12, 13, 14, 9] },
  { eid: ELEMENT_IDS.c3, kind: 'move', route: [6, 11, 12, 13, 14, 9] },
  { eid: ELEMENT_IDS.hq, kind: 'move', route: [15, 11, 12] },
];

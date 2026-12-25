/**
 * Test helpers: a minimal scenario builder so each test can set up exactly the situation it needs (two
 * units in one hex, one on a road, a cut-off unit). Map rows use the demo legend plus the pack's kinds:
 * . open, r road, f forest, v village, s stream, b bridge, h hill, t trench, m marsh, w ford, g ravine.
 */
import type { ForceSpec, OrderInput, Scenario, SimEvent, TerrainKind, World } from '../src/core/types.ts';
import { PLAYER } from '../src/core/types.ts';
import { buildWorld, checksum, step } from '../src/core/index.ts';

/** The reference company of the calibration (110 men), marksmanship 50. */
export const COMPANY: ForceSpec['toe'] = { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 50 };

const LEGEND: Record<string, TerrainKind> = {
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

export interface TinySpec {
  /** terrain rows, one legend character per column; default 3 x 3 open */
  rows?: string[];
  forces: ForceSpec[];
  tickS?: number;
  durationS?: number;
  seed?: number;
  /** objectives: default none, so the scenario can only end by time */
  objectives?: number[];
  holdTurns?: number;
  victorySide?: 0 | 1;
  turnS?: number;
  orderEdge?: [0 | 1, 'west' | 'east'][];
  /** anything else the scenario carries, written over the defaults (capacityMen, enemyPlan, victory kinds) */
  extra?: Partial<Scenario>;
}

/** A ForceSpec with the defaults most tests want. */
export function force(
  id: string,
  hex: number,
  toe: ForceSpec['toe'],
  side: 0 | 1 = PLAYER,
  extra: Partial<ForceSpec> = {},
): ForceSpec {
  return { id, name: id, side, hex, toe, directive: side === PLAYER ? 'player' : 'static', rallyHex: hex, ...extra };
}

/** A TOE row: rifles, SMG, LMG, HMG, marksmanship. */
export function toe(rifles: number, smg = 0, lmg = 0, hmg = 0, marksmanship = 50): ForceSpec['toe'] {
  return { rifles, smg, lmg, hmg, marksmanship };
}

/** Build a small scenario from a spec, with sane defaults for everything unnamed. */
export function tinyScenario(spec: TinySpec): Scenario {
  const rows = spec.rows ?? ['...', '...', '...'];
  const tickS = spec.tickS ?? 60;
  return {
    id: 'tiny',
    title: 'test',
    seed: spec.seed ?? 1,
    time: { durationS: spec.durationS ?? 4 * 3600, compression: 1, baseTickS: tickS, pauseAllowed: true, turnS: spec.turnS ?? 3600 },
    cadence: { supply: Math.max(1, Math.round(3600 / tickS)), report: Math.max(1, Math.round(600 / tickS)) },
    map: { cols: rows[0].length, rows: rows.length, rowsTerrain: rows, legend: { ...LEGEND } },
    hexEdgeMm: 250000,
    aggregation: 1,
    orderEdge: spec.orderEdge ?? [[0, 'west'], [1, 'east']],
    forces: spec.forces,
    victory: { side: spec.victorySide ?? PLAYER, objectiveHexes: spec.objectives ?? [], holdTurns: spec.holdTurns ?? 1 },
    ...spec.extra,
  };
}

/** Advance a built world `ticks` steps with the scheduled orders. */
export function run(w: World, ticks: number, ordersAt: Map<number, OrderInput[]> = new Map()): World {
  for (let i = 0; i < ticks && !w.over; i++) {
    const batch = ordersAt.get(w.tick) ?? [];
    step(w, batch.map((o) => ({ eid: o.eid, kind: o.kind, route: [...o.route] })));
  }
  return w;
}

/** Checksum after every tick. */
export function checksumSeries(s: Scenario, ticks: number, ordersAt: Map<number, OrderInput[]> = new Map()): string[] {
  const w = buildWorld(s);
  const out: string[] = [];
  for (let i = 0; i < ticks && !w.over; i++) {
    const batch = ordersAt.get(w.tick) ?? [];
    step(w, batch.map((o) => ({ eid: o.eid, kind: o.kind, route: [...o.route] })));
    out.push(checksum(w));
  }
  return out;
}

/** Every event of one kind. */
export function eventsOf(w: World, kind: SimEvent['kind']): SimEvent[] {
  return w.events.filter((e) => e.kind === kind);
}

/** The first event of one kind, or undefined. */
export function firstEvent(w: World, kind: SimEvent['kind']): SimEvent | undefined {
  return w.events.find((e) => e.kind === kind);
}

/** A company ordered through a held hex, run until contact stops it on the hex boundary; its route still leads on. */
export function walksIntoContact(tickS = 60, rows = ['....']): World {
  const w = buildWorld(tinyScenario({ rows, tickS, durationS: 2 * 3600, forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 1 })] }));
  step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
  while (w.elements[0].hex !== 1) step(w);
  return w;
}

/**
 * World and scenario types for the M1 engine. Everything the simulation persists
 * is an integer or an array of integers (A10); non-integer quantities are stored
 * in fixed point with FX = 10^6 decimals.
 */
import type { WeaponClass } from '../data/norms.ts';

/** 0 = RKKA (the player), 1 = Wehrmacht. The Wehrmacht is never playable (spec §4). */
export type Side = 0 | 1;

export const PLAYER: Side = 0;
export const ENEMY: Side = 1;

/**
 * Ground. The first six kinds are the demo's; the last five came with the scenario pack
 * (see SCENARIOS.md). `stream` and `ravine` cannot be entered; a `ford` is a stream hex
 * that can be waded, slowly.
 *
 * M1: this legend is the hex-aid layer the PLAYER sees and the base recipe the field is
 * painted from; resolution itself reads the lattice (field.ts).
 */
export type TerrainKind = 'open' | 'road' | 'forest' | 'village' | 'stream' | 'bridge' | 'hill' | 'trench' | 'marsh' | 'ford' | 'ravine';
export const TERRAIN_KINDS: TerrainKind[] = ['open', 'road', 'forest', 'village', 'stream', 'bridge', 'hill', 'trench', 'marsh', 'ford', 'ravine'];

// ---------------------------------------------------------------------------
// The field lattice (M1): materials, paint layers, field state
// ---------------------------------------------------------------------------

/**
 * Terrain materials. The four base materials (open, forest, urban, water) are
 * what a scenario paints; the three broken ones (crater, blowdown, rubble) are
 * what battle damage converts base material INTO — M1's rule is transformation,
 * not destruction (rubble covers better than standing buildings, the Stalingrad
 * lesson; blowdown slows movement more than standing forest). Broken materials
 * are never painted directly by scenario data.
 */
export type MaterialId = 'open' | 'forest' | 'urban' | 'water' | 'crater' | 'blowdown' | 'rubble';
export const MATERIALS: MaterialId[] = ['open', 'forest', 'urban', 'water', 'crater', 'blowdown', 'rubble'];
/** The materials scenario data may paint. Broken materials are damage output only. */
export const BASE_MATERIALS: MaterialId[] = ['open', 'forest', 'urban', 'water'];

/** A point a paint layer refers to: hex (row, col) plus mm offsets. */
export interface LayerPoint {
  r: number;
  c: number;
  dxMm?: number;
  dyMm?: number;
}

/** Paint a disc of a material at a weight, elevation and/or trench capital. */
export interface DiscLayer {
  kind: 'disc';
  at: LayerPoint;
  radiusMm: number;
  material: MaterialId;
  /** how much of the cell the material takes, permille (added, not replaced) */
  weightPermille: number;
  elevDmDelta?: number;
  trenchX1E6?: number;
}

/** Paint a strip (a segment with a width) of a material at a weight. */
export interface StripLayer {
  kind: 'strip';
  from: LayerPoint;
  to: LayerPoint;
  widthMm: number;
  material: MaterialId;
  weightPermille: number;
  elevDmDelta?: number;
  trenchX1E6?: number;
}

export type LayerSpec = DiscLayer | StripLayer;

/**
 * The lattice itself. Composition channels are permille (sum exactly 1000 per
 * cell); elevation decimetres; damage permille 0..1000; trench capital X1E6.
 * matOpen/matForest/matUrban/matWater are scenario data (like m0's `terrain`
 * array); damageX1E3 and trenchX1E6 are dynamic state the checksum must see.
 */
export interface FieldState {
  /** cells per hex step (per-scenario tunable; default 4) */
  cellsPerHex: number;
  cellEdgeMm: number;
  cols: number;
  rows: number;
  n: number;
  /** origin corner of the lattice, mm (min-x/min-y) */
  minX: number;
  minY: number;
  matOpen: Int32Array;
  matForest: Int32Array;
  matUrban: Int32Array;
  matWater: Int32Array;
  elevationDm: Int16Array;
  /** battle damage, permille — converts base material to broken (state) */
  damageX1E3: Int16Array;
  /** fixed capital: trench stock, X1E6 (state) */
  trenchX1E6: Int32Array;
}

// ---------------------------------------------------------------------------
// Belligerents (M1): who fights, on whose side, and who may be played
// ---------------------------------------------------------------------------

export type Alignment = 'allies' | 'axis';

/**
 * A nation at war. The player may command any Allied nation and no Axis nation
 * (the designer's standing rule: never a game where the player plays a
 * fascist). For M1 the table carries the two nations the scenarios use; other
 * Allied nations are future rows, not code changes.
 */
export interface Belligerent {
  id: string;
  name: string;
  alignment: Alignment;
  /** false for every Axis nation, always (validateScenario enforces it) */
  playable: boolean;
}

export const BELLIGERENTS: Belligerent[] = [
  { id: 'rkka', name: 'Red Army', alignment: 'allies', playable: true },
  { id: 'wehrmacht', name: 'Wehrmacht', alignment: 'axis', playable: false },
];

/** Kinds a unit cannot enter. */
export const IMPASSABLE: TerrainKind[] = ['stream', 'ravine'];

/**
 * Off-map hexes. A route may end in one of these: the unit marches to the map edge and
 * leaves the field. Only the west and east edges exist as exits (the two edges order
 * runners arrive by, A8); a unit leaves by the edge its line of retreat is scripted to.
 */
export const EXIT_WEST = -1;
export const EXIT_EAST = -2;
export type ExitEdge = 'west' | 'east';

/** True when a "hex" is an off-map exit code. */
export function isExit(hex: number): boolean {
  return hex === EXIT_WEST || hex === EXIT_EAST;
}

/**
 * A unit's stance. 'hold' stands and fights with everyone; 'move' marches, and in
 * contact closes on the enemy with part of its heads; 'retreat' is the ordered
 * fighting withdrawal a force trained in the fightingRetreat doctrine executes:
 * it marches and fires simultaneously to leave a hex the enemy is in, before it is
 * broken and has to yield (flight, nobody firing); 'yield' is that flight; and
 * 'ineffective' is out of the fight, pinned or gone from the map's business.
 */
export type Posture = 'hold' | 'move' | 'retreat' | 'yield' | 'ineffective';

/**
 * Morale, the social contagion (morale.ts). 'nominal' is the default stance: not
 * happy (there is a war on), not debilitated. 'high' and 'low' are transitory
 * states that modify a unit's effectiveness; 'routing' is out of control —
 * running from the nearest threat toward the nearest safe ground, or surrendering
 * if overrun with nowhere to run (POWs are pinned for M0).
 */
export type MoraleState = 'nominal' | 'high' | 'low' | 'routing';

/**
 * A doctrine is a standing rule, scenario data per force, that changes what an
 * order means in a given situation. The first is the ordered fighting retreat:
 * a force trained in it can be told to retreat, and its units then break contact
 * deliberately, marching with part of their heads while the rest keep firing,
 * instead of holding until broken and fleeing without fighting (A6).
 */
export type DoctrineId = 'fightingRetreat';
export const DOCTRINES: DoctrineId[] = ['fightingRetreat'];

/** What an element's march is doing this sub-step (factory.ts plans it). */
export type March = 'none' | 'advance' | 'close' | 'retreat' | 'withdraw';

export type Gear = 0 | 1 | 2 | 3; // rifle, smg, lmg, hmg
export const GEAR_CLASS: WeaponClass[] = ['rifle', 'smg', 'lmg', 'hmg'];

export type SoldierStatus = 0 | 1; // 0 = present, 1 = casualty (A5: one outcome for now)

// ---------------------------------------------------------------------------
// Scenario (data)
// ---------------------------------------------------------------------------

export interface TimeSpec {
  /** simulated seconds the scenario lasts */
  durationS: number;
  /** real-time speed-up the renderer should use (outside the deterministic core) */
  compression: number;
  /** A3: the tick is scenario data; every formula takes the dt it is given */
  baseTickS: number;
  pauseAllowed: boolean;
  /** length of one "turn" for victory purposes (A12), in simulated seconds */
  turnS: number;
}

/** Phase cadences as multiples of the base tick. Combat and recovery are not
 *  here: they advance with every tick, in sub-steps of at most 60 s (A3). */
export interface CadenceSpec {
  supply: number;
  report: number;
}

export interface MapSpec {
  cols: number;
  rows: number;
  /** one string per row, one legend character per column */
  rowsTerrain: string[];
  legend: Record<string, TerrainKind>;
  /** paint layers over the hex base recipes, applied in order (field.ts) */
  layers?: LayerSpec[];
}

export interface ToeSpec {
  rifles: number;
  smg: number;
  lmg: number;
  hmg: number;
  /** mean marksmanship score 1-99 (50 = trained average, factor 1.0) */
  marksmanship: number;
}

export interface ForceSpec {
  id: string;
  name: string;
  side: Side;
  /** which nation the force belongs to (BELLIGERENTS id); defaults by side */
  belligerent?: string;
  /** starting hex index */
  hex: number;
  toe: ToeSpec;
  /** 'player' = waits for orders; 'static' = holds its hex and auto-engages */
  directive: 'player' | 'static';
  /** fallback point used when the element has to yield a hex */
  rallyHex: number;
  /** doctrines the force is trained in (scenario data; types.ts DOCTRINES lists the ids) */
  doctrine?: DoctrineId[];
  /** simulated second the force marches onto the map. Omitted or 0: on the map from the
   *  start. A multiple of the combat sub-step, so it lands on the same clock at every tick. */
  arriveAtS?: number;
  /** the map edge its line of retreat leaves by. A beaten unit whose rally point is on
   *  that edge leaves the field instead of yielding another hex. `rallyHex` must lie on it. */
  retreatEdge?: ExitEdge;
}

/**
 * One scripted order for the Wehrmacht. The Wehrmacht is never playable (spec §4), so
 * its orders are scenario data and the reducer applies them when they fall due: a replay
 * needs no policy for either side.
 */
export interface EnemyStep {
  id: string;
  /** the unit (its index in `forces`) */
  eid: number;
  /** due from this clock, in simulated seconds */
  atClockS?: number;
  /** due only once a player unit stands in one of these hexes (a tripwire) */
  whenPlayerIn?: number[];
  /** 'move' marches the shortest path to `to`, through `via` first; 'hold' stops the unit
   *  where it is; 'retreat' marches the path while fighting — it needs the doctrine */
  kind: OrderKind;
  via?: number[];
  /** destination hex, or EXIT_WEST / EXIT_EAST to leave the field by that edge */
  to?: number;
}

export interface VictorySpec {
  side: Side;
  objectiveHexes: number[];
  /** consecutive turns every objective hex must be occupied (A12) */
  holdTurns: number;
  /** Leaving the field: `side` wins once every unit listed has left the map with men alive,
   *  and loses the moment one of them is destroyed before it gets out. Objectives are not used. */
  exitUnits?: number[];
  /** Annihilation: `side` wins once no unit of the other side is left on the map, and loses
   *  the moment one of them leaves it. Objectives are not used. */
  annihilate?: boolean;
}

export interface Scenario {
  id: string;
  title: string;
  seed: number;
  time: TimeSpec;
  cadence: CadenceSpec;
  map: MapSpec;
  hexEdgeMm: number;
  /** soldiers per element token. Locked to 1 in M0 (A11: every soldier is always a record). */
  aggregation: number;
  /** lattice cells per hex step, the field resolution (M1). Default 4 (field.ts). */
  latticeCellsPerHex?: number;
  forces: ForceSpec[];
  /** map edge from which each side's order runners start (A8) */
  orderEdge: [Side, 'west' | 'east'][];
  victory: VictorySpec;
  /** men of one side a hex can hold. A unit that would overfill a hex waits at its boundary,
   *  so reserves queue behind the front. Omitted: no limit, which is the M0 rule. */
  capacityMen?: number;
  /** the Wehrmacht's scripted orders, applied by the reducer when they fall due */
  enemyPlan?: EnemyStep[];
}

// ---------------------------------------------------------------------------
// World (state)
// ---------------------------------------------------------------------------

export interface SoldierSoA {
  n: number;
  element: Int32Array;
  /** 1-99 */
  marksmanship: Uint8Array;
  status: Uint8Array;
  // Dormant fields (present from day one, read by no M0 process).
  origin: Uint8Array;
  education: Uint8Array;
  horsemanship: Uint8Array;
  gear: Uint8Array;
}

/** A unit that moves and fights on one hex. Company-sized in the demo. */
export interface Element {
  id: number;
  side: Side;
  name: string;
  directive: 'player' | 'static';
  rallyHex: number;
  /** doctrines the element's force is trained in (scenario data; see ForceSpec) */
  doctrine: DoctrineId[];
  /** the map edge its line of retreat leaves by (scenario data; see ForceSpec) */
  retreatEdge?: ExitEdge;

  /** soldier index range [soldierFirst, soldierLast) in the SoA */
  soldierFirst: number;
  soldierLast: number;
  roster: number;
  casualtyCount: number;
  /** simulated second the element marched onto the map (0 = from the start) */
  arriveAtS: number;
  /** false until the element has arrived */
  arrived: boolean;
  /** true once the element has left the field through a map edge: it takes no further part
   *  and its men are not losses */
  left: boolean;

  hex: number;
  posture: Posture;
  /** the direction the front points, in the neighbours' order (E, W, NE, NW, SE,
   *  SW); it follows the leg while marching and holds otherwise (M1.1b; the
   *  footprint shapes it sizes are TUNE pending research) */
  facing: number;
  /** how far the compression walk has carried the men from column into the firing
   *  line, mm (M1.1d); the arrived share of the bodies fires, the rest are still
   *  deploying. Resets to the column when the element marches out of contact.
   *  Checksummed */
  compressionMm: number;
  /** continuous position, mm — the state the march machinery writes every
   *  sub-step (M1.1a); the address `hex` still flips when a leg completes,
   *  not when the position crosses into the next hex. The checksum sees it
   *  because it moves with banked */
  xmm: number;
  ymm: number;
  /** remaining hexes to visit; route[0] is the hex being entered */
  route: number[];
  bankedMm: number;
  legStartClock: number;
  legSpeedMmPerH: number;

  /** weapon counts (static) */
  counts: Record<WeaponClass, number>;
  /** carried stocks, X1E6 rounds / kcal / ml (A7) */
  rifleRoundsX1E6: number;
  smgRoundsX1E6: number;
  foodKcalX1E6: number;
  waterMlX1E6: number;
  /** need carry accumulators per caliber pool, so consumption over time matches the norms exactly */
  needAccX1E6: [number, number];

  /** man-equivalents suppressed, X1E6 */
  suppressionX1E6: number;
  /** seconds carried toward the next whole recovery minute (A3: recovery is applied per clock minute, not per tick) */
  recoverAccS: number;
  melee: boolean;
  /** shortages already reported once (so the event fires on the transition, not every tick):
   *  bit0 rifle-calibre rounds, bit1 pistol-calibre rounds, bit2 water, bit3 rations */
  shortageSeen: number;
  /** true once the element has yielded; cleared when it rallies */
  ineffective: boolean;
  /** morale, the social contagion (morale.ts): nominal is the default; high and low
   *  are transitory quality modifiers, routing is out of control */
  morale: MoraleState;
  /** charge of the current morale state, X1E6; decays by the half-life (morale.ts) */
  moraleChargeX1E6: number;
  /** seconds carried toward the next whole morale minute (A3, like recoverAccS) */
  moraleAccS: number;
  /** true once the element surrendered to an enemy that overran its rout (morale.ts);
   *  POWs are pinned for M0: captured = destroyed, the men are removed from the map */
  captured: boolean;

  /** diagnostics from the most recent combat sub-step (X1E6) */
  lastVolumeX1E6: number;
  lastInflictPerLaborHourX1E6: number;
  lastAimX1E6: number;
  lastResistPermille: number;
  /** the labour plan of the most recent combat sub-step (X1E6) */
  lastFightHeads: number;
  lastMarchHeads: number;
  /** what the march of the most recent sub-step was doing (diagnostic; factory.ts) */
  lastMarch: March;
}

/**
 * 'move' marches the route; 'hold' stands and fights; 'retreat' is the ordered
 * fighting withdrawal — a route out that the unit walks while its fire base keeps
 * fighting. Only a force trained in the fightingRetreat doctrine accepts one.
 */
export type OrderKind = 'move' | 'hold' | 'retreat';

export interface Order {
  id: number;
  eid: number;
  kind: OrderKind;
  /** hex indices, the first being the unit's hex at submission time */
  route: number[];
  submitClock: number;
}

/** An order in transit: a runner walking from the map edge (A8). */
export interface Runner {
  order: Order;
  hex: number;
  route: number[];
  bankedMm: number;
  legStartClock: number;
  legSpeedMmPerH: number;
}

export type EventKind =
  | 'ScenarioStart'
  | 'OrderSubmitted'
  | 'OrderDelivered'
  | 'OrderIntercepted'
  | 'OrderRefused'
  | 'OrderBlocked'
  | 'Blocked'
  | 'Contact'
  | 'EngagementEnd'
  | 'Shortage'
  | 'MeleeFallback'
  | 'Loss'
  | 'ElementIneffective'
  | 'YieldBlocked'
  | 'Withdrawal'
  | 'FightingWithdrawal'
  | 'ElementRallied'
  | 'ObjectiveTurnHeld'
  | 'Victory'
  | 'TimeExpired'
  | 'Report'
  | 'Arrival'
  | 'LeftMap'
  | 'EnemyOrder'
  | 'MoraleState'
  | 'Rout'
  | 'Surrender';

export interface ReportRow {
  eid: number;
  present: number;
  losses: number;
  rifleRounds: number;
  smgRounds: number;
  suppressionPct: number;
  effectivenessPct: number;
  posture: Posture;
  hex: number;
}

export interface SimEvent {
  clock: number;
  kind: EventKind;
  eid?: number;
  hex?: number;
  orderId?: number;
  /** element ids (Contact, EngagementEnd, OrderIntercepted) */
  eids?: number[];
  soldier?: number;
  reason?: string;
  rows?: ReportRow[];
  turn?: number;
  side?: Side;
  to?: number;
  /** men that left the field with the element (LeftMap) */
  men?: number;
  /** index of the Wehrmacht plan step an EnemyOrder, OrderBlocked or OrderRefused came from */
  step?: number;
  /** the morale state an element entered or left (MoraleState event) */
  state?: MoraleState;
  /** the morale state it came from (MoraleState event) */
  from?: string;
}

export interface World {
  scenario: Scenario;
  seed: number;
  clock: number;
  tick: number;
  cols: number;
  rows: number;
  /** terrain code per hex (index into TERRAIN_KINDS) — the player-aid layer */
  terrain: Uint8Array;
  passable: Uint8Array;
  /** centre coordinates in mm (for renderers and reports) */
  centerXmm: Int32Array;
  centerYmm: Int32Array;
  /** the field lattice: the continuous terrain the resolution reads (M1) */
  field: FieldState;
  /** belligerent id per element, index-aligned with elements (M1) */
  belligerents: string[];

  soldiers: SoldierSoA;
  elements: Element[];
  runners: Runner[];
  nextOrderId: number;

  /** hexes with both sides present, ascending */
  contactHexes: number[];
  /** seconds the player has continuously held all objective hexes */
  holdX: number;
  /** indices of the Wehrmacht plan steps that have fired, in the order they fired */
  planFired: number[];
  winner: Side | null;
  over: boolean;

  events: SimEvent[];
}

// ---------------------------------------------------------------------------
// Orders as the player submits them (before the reducer stamps them)
// ---------------------------------------------------------------------------

export interface OrderInput {
  eid: number;
  kind: OrderKind;
  route: number[];
}

export interface LoggedOrder extends OrderInput {
  /** simulation clock at which the order is handed to the runner */
  atClock: number;
  /** id the simulation stamped on the delivered order (for reports only) */
  orderId: number;
}

/** Persisted game: a world snapshot plus the order log (spec §13). */
export interface SavedGame {
  scenarioId: string;
  seed: number;
  /** clock of the snapshot (0 = from the start) */
  snapshotClock: number;
  orders: LoggedOrder[];
}
